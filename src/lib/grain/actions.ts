import { isCanonicalResourceUri, parseCanonicalResourceUri } from '@atcute/lexicons/syntax';
import { now } from '@atcute/tid';
import { checkViewer, deleteMatching, recordKey, type ViewerRecords } from '../viewer-records.js';

export const GRAIN_FAVORITE_COLLECTION = 'social.grain.favorite';
export const GRAIN_COMMENT_COLLECTION = 'social.grain.comment';
export type GrainFavoriteRecord = {
	$type: typeof GRAIN_FAVORITE_COLLECTION;
	subject: string;
	createdAt: string;
};
export type GrainCommentRecord = {
	$type: typeof GRAIN_COMMENT_COLLECTION;
	subject: string;
	text: string;
	createdAt: string;
};
type Space = { space?: string; privateSpace?: string };
export type GrainSummary = Space & {
	uri: string;
	viewer?: { fav?: string };
	favCount?: number;
	commentCount?: number;
};
export type GrainComment<Profile = { did: string }> = {
	uri: string;
	text: string;
	createdAt: string;
	author: Profile;
};
export type GrainThread = Space & {
	comments: (GrainComment & Space & { muted?: boolean })[];
	totalCount?: number;
	cursor?: string;
};
export type GrainActionAdapter<Profile extends { did: string }> = Omit<
	ViewerRecords<GrainFavoriteRecord | GrainCommentRecord>,
	'list'
> & {
	summary(uri: string): Promise<GrainSummary | undefined>;
	thread(input: { subject: string; limit: number; cursor?: string }): Promise<GrainThread>;
	profiles(actors: string[]): Promise<Profile[]>;
	self(): Profile | null | undefined;
	summaryMs: number;
	threadMs: number;
	localCommentMs: number;
};

let segmenter: Intl.Segmenter | undefined;
export function validGrainComment(text: string) {
	// Other Grain helpers still work without grapheme segmentation. Never guess the limit.
	if (
		typeof Intl.Segmenter !== 'function' ||
		!text.trim() ||
		new TextEncoder().encode(text).length > 3000
	)
		return false;
	segmenter ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' });
	return Array.from(segmenter.segment(text)).length <= 300;
}

/** Share one per viewer. The adapter checks the session again at dispatch, before doing IO. */
export function batchGrainSummaries(read: (uris: string[]) => Promise<GrainSummary[]>) {
	let batch: { uris: string[]; views: Promise<GrainSummary[]> } | undefined;
	return async (uri: string) => {
		if (!batch || batch.uris.length >= 25) {
			const uris: string[] = [];
			const views = new Promise<void>((resolve) => setTimeout(resolve)).then(() => {
				if (batch?.uris === uris) batch = undefined;
				return read(uris);
			});
			batch = { uris, views };
		}
		if (!batch.uris.includes(uri)) batch.uris.push(uri);
		return (await batch.views).find((view) => view.uri === uri);
	};
}

/** Share one per gallery and sign-in. Pass the displayed intent, never toggle after a read. */
export class GrainActions<Profile extends { did: string }> {
	favorite?: string;
	likes = 0;
	count = 0;
	ready = false;
	summaryFailed = false;
	liking = false;
	loading = false;
	posting = false;
	cursor?: string;
	loaded = false;
	refreshFailed = false;
	#rows: GrainComment<Profile>[] = [];
	#local = new Map<string, GrainComment<Profile>>();
	#checkedAt = 0;
	#threadAt = 0;
	#reading?: Promise<void>;
	#likeKey?: string;
	#writingFavorite = false;
	#retry?: { text: string; rkey: string };
	constructor(
		readonly uri: string,
		private readonly viewer: GrainActionAdapter<Profile>
	) {
		if (
			!isCanonicalResourceUri(uri) ||
			parseCanonicalResourceUri(uri).collection !== 'social.grain.gallery'
		)
			throw new Error('Invalid gallery');
	}
	/** Reevaluate app moderation against current profiles and preferences on every render. */
	visibleComments(visible: (row: GrainComment<Profile>) => boolean) {
		return this.viewer.current() && !this.refreshFailed ? this.#rows.filter(visible) : [];
	}
	#changed() {
		if (this.viewer.current()) this.viewer.changed?.();
	}
	load() {
		if (this.#reading) return this.#reading;
		if (
			this.ready &&
			(this.#writingFavorite || Date.now() - this.#checkedAt < this.viewer.summaryMs)
		)
			return Promise.resolve();
		this.summaryFailed = false;
		this.#reading = this.#summary()
			.catch((error) => {
				this.summaryFailed = true;
				throw error;
			})
			.finally(() => {
				this.#reading = undefined;
				this.#changed();
			});
		this.#changed();
		return this.#reading;
	}
	async #summary() {
		checkViewer(this.viewer);
		const view = await this.viewer.summary(this.uri);
		checkViewer(this.viewer);
		if (!view || view.uri !== this.uri || view.space || view.privateSpace)
			throw new Error('Public gallery unavailable');
		const fav = view.viewer?.fav;
		if (fav !== undefined && !recordKey(fav, this.viewer.did, GRAIN_FAVORITE_COLLECTION))
			throw new Error('Not your favorite');
		this.favorite = fav;
		this.likes = view.favCount ?? 0;
		if (!this.loaded) this.count = view.commentCount ?? 0;
		this.#checkedAt = Date.now();
		this.ready = true;
	}
	async setFavorite(wanted: boolean) {
		if (this.liking) return;
		this.liking = true;
		this.#changed();
		try {
			await this.load();
			checkViewer(this.viewer);
			const before = this.favorite;
			if (!!before === wanted) return;
			const count = this.likes;
			this.#writingFavorite = true;
			this.likes = Math.max(0, count + (before ? -1 : 1));
			this.favorite = before ? undefined : 'pending';
			this.#changed();
			try {
				if (before) {
					await deleteMatching(
						this.viewer,
						GRAIN_FAVORITE_COLLECTION,
						before,
						(value) => (value as Partial<GrainFavoriteRecord> | null)?.subject === this.uri
					);
				} else {
					const rkey = (this.#likeKey ??= now());
					this.favorite = await this.#create(
						{
							$type: GRAIN_FAVORITE_COLLECTION,
							subject: this.uri,
							createdAt: new Date().toISOString()
						},
						rkey
					);
					this.#likeKey = undefined;
				}
				this.#checkedAt = Date.now();
			} catch (error) {
				this.likes = count;
				this.favorite = before;
				throw error;
			}
		} finally {
			this.#writingFavorite = false;
			this.liking = false;
			this.#changed();
		}
	}
	async #create(record: GrainFavoriteRecord | GrainCommentRecord, rkey: string) {
		checkViewer(this.viewer);
		const { uri } = await this.viewer.create({
			repo: this.viewer.did,
			collection: record.$type,
			rkey,
			record
		});
		checkViewer(this.viewer);
		if (recordKey(uri, this.viewer.did, record.$type) !== rkey)
			throw new Error('Could not verify saved record');
		return uri;
	}
	async comments(more = false) {
		if (this.loading || this.posting) return;
		if (
			more
				? !this.cursor || this.refreshFailed
				: this.loaded && !this.refreshFailed && Date.now() - this.#threadAt < this.viewer.threadMs
		)
			return;
		this.loading = true;
		this.#changed();
		try {
			await this.load();
			checkViewer(this.viewer);
			const page = await this.viewer.thread({
				subject: this.uri,
				limit: 25,
				cursor: more ? this.cursor : undefined
			});
			checkViewer(this.viewer);
			if (page.space || page.privateSpace) throw new Error('Not a public thread');
			const received = page.comments.slice(0, 25);
			const comments = received.filter(
				(c) =>
					!c.muted &&
					!c.space &&
					!c.privateSpace &&
					recordKey(c.uri, c.author?.did, GRAIN_COMMENT_COLLECTION) &&
					typeof c.text === 'string'
			);
			const actors = [...new Set(comments.map((c) => c.author.did))];
			const profiles = actors.length ? await this.viewer.profiles(actors) : [];
			checkViewer(this.viewer);
			// Replace all pages on refresh. Even a muted index echo retires the local copy.
			const rows = new Map<string, GrainComment<Profile>>();
			if (more) for (const row of this.#rows) if (!this.#local.has(row.uri)) rows.set(row.uri, row);
			for (const { uri } of received) {
				this.#local.delete(uri);
				rows.delete(uri);
			}
			for (const [uri, row] of this.#local)
				if (Date.now() - Date.parse(row.createdAt) >= this.viewer.localCommentMs)
					this.#local.delete(uri);
			for (const { uri, text, createdAt, author } of comments) {
				const profile = profiles.find((p) => p.did === author.did);
				if (profile) rows.set(uri, { uri, text, createdAt, author: profile });
			}
			this.#rows = [...rows.values(), ...this.#local.values()];
			this.cursor = page.cursor;
			if (page.totalCount !== undefined)
				this.count = page.totalCount + (page.cursor ? 0 : this.#local.size);
			if (!more) this.#threadAt = Date.now();
			this.loaded = true;
			this.refreshFailed = false;
		} catch (error) {
			this.refreshFailed = !more;
			throw error;
		} finally {
			this.loading = false;
			this.#changed();
		}
	}
	async comment(text: string) {
		text = text.trim();
		if (
			!this.loaded ||
			this.refreshFailed ||
			this.loading ||
			this.posting ||
			!validGrainComment(text)
		)
			return false;
		checkViewer(this.viewer);
		this.posting = true;
		this.count++;
		this.#changed();
		const createdAt = new Date().toISOString();
		const rkey = this.#retry?.text === text ? this.#retry.rkey : now();
		try {
			const uri = await this.#create(
				{ $type: GRAIN_COMMENT_COLLECTION, subject: this.uri, text, createdAt },
				rkey
			);
			this.#retry = undefined;
			const author = this.viewer.self();
			if (author?.did === this.viewer.did) {
				const row = { uri, text, createdAt, author };
				this.#local.set(uri, row);
				this.#rows = [...this.#rows.filter((row) => row.uri !== uri), row];
			}
			return true;
		} catch (error) {
			this.#retry = { text, rkey };
			this.count--;
			throw error;
		} finally {
			this.posting = false;
			this.#changed();
		}
	}
}
