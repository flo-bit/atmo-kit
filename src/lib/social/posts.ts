import { isActorIdentifier, isRecordKey } from '@atcute/lexicons/syntax';
import type { Facet } from './richtext.js';
import { blueskyProfileUrl } from './urls.js';
export type PostEmbed =
	| {
			type: 'images';
			images: { src: string; fullsize?: string; alt: string; width?: number; height?: number }[];
	  }
	| { type: 'external'; uri: string; title: string; description?: string; image?: string }
	| {
			type: 'video';
			playlist: string;
			poster?: string;
			alt?: string;
			/** Width divided by height. */
			aspectRatio?: number;
			/** A looping, silent clip presented like a GIF. */
			gif?: boolean;
	  }
	| { type: 'quote'; post?: PostData; unavailable?: boolean; reason?: 'blocked' | 'detached' }
	| {
			type: 'record';
			kind: 'feed' | 'list' | 'starter-pack' | 'labeler';
			href: string;
			title: string;
			description?: string;
			image?: string;
			handle?: string;
	  }
	| { type: 'unsupported' };
export type PostData = {
	uri: string;
	href: string;
	author: { did: string; handle: string; name: string; avatar?: string };
	text: string;
	facets?: Facet[];
	createdAt?: string;
	replyCount?: number;
	repostCount?: number;
	likeCount?: number;
	embeds?: PostEmbed[];
	/** Leave undefined when replies were not loaded; `NestedComments` then links to the rest. */
	replies?: PostData[];
};
type PostRecord = { text?: string; facets?: Facet[]; createdAt?: string };

/** An image in a post record's embed, named by its blob. */
export type PostRecordImage = { cid: string; mimeType: string; alt: string };

/**
 * The images a post **record** embeds (`app.bsky.embed.images`, also as the media of a
 * `recordWithMedia`), as an embed to show. For posts an app reads as records rather than as
 * AppView views, such as posts in a group's space, whose images are on no public CDN: `src`
 * gives each image's address from its blob (a path the app itself serves, or a web address),
 * or nothing to leave that image out. Undefined when the record embeds no image that is shown.
 */
export function postRecordImages(
	embed: unknown,
	src: (image: PostRecordImage) => string | null | undefined
): Extract<PostEmbed, { type: 'images' }> | undefined {
	const object = (value: unknown) =>
		value && typeof value === 'object' && !Array.isArray(value)
			? (value as Record<string, unknown>)
			: undefined;
	let media = object(embed);
	if (media?.$type === 'app.bsky.embed.recordWithMedia') media = object(media.media);
	if (media?.$type !== 'app.bsky.embed.images' || !Array.isArray(media.images)) return undefined;
	const images = media.images.flatMap((entry: unknown) => {
		const image = object(entry);
		const blob = object(image?.image);
		const cid = object(blob?.ref)?.$link;
		if (!image || typeof cid !== 'string' || typeof blob?.mimeType !== 'string') return [];
		const alt = typeof image.alt === 'string' ? image.alt : '';
		const address = src({ cid, mimeType: blob.mimeType, alt });
		if (!address) return [];
		const ratio = object(image.aspectRatio);
		const size = (value: unknown) =>
			typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
		const width = size(ratio?.width);
		const height = size(ratio?.height);
		return [{ src: address, alt, ...(width && height ? { width, height } : {}) }];
	});
	return images.length ? { type: 'images', images } : undefined;
}
type ActorView = { did: string; handle: string; displayName?: string; avatar?: string };
/** The public AppView view shape; no session or network dependency. */
export type BlueskyPostView = {
	uri: string;
	author: ActorView;
	record?: PostRecord;
	value?: PostRecord;
	embed?: BlueskyEmbedView;
	embeds?: BlueskyEmbedView[];
	replyCount?: number;
	repostCount?: number;
	likeCount?: number;
};
type RecordView = {
	$type?: string;
	uri?: string;
	author?: { did: string; handle?: string; displayName?: string; avatar?: string };
	creator?: ActorView;
	value?: PostRecord;
	record?: unknown;
	embeds?: BlueskyEmbedView[];
	displayName?: string;
	name?: string;
	description?: string;
	avatar?: string;
	blocked?: boolean;
	detached?: boolean;
	notFound?: boolean;
	replyCount?: number;
	repostCount?: number;
	likeCount?: number;
};
type BlueskyEmbedView = {
	$type?: string;
	images?: {
		thumb: string;
		fullsize?: string;
		alt: string;
		aspectRatio?: { width: number; height: number };
	}[];
	items?: {
		$type?: string;
		thumbnail?: string;
		fullsize?: string;
		alt?: string;
		aspectRatio?: { width: number; height: number };
	}[];
	external?: { uri: string; title: string; description?: string; thumb?: string };
	playlist?: string;
	thumbnail?: string;
	alt?: string;
	aspectRatio?: { width: number; height: number };
	presentation?: string;
	record?: RecordView;
	media?: BlueskyEmbedView;
};

/**
 * The values an account or a record's author may apply to their own content that call for
 * hiding it or putting it behind a warning. Anything else self-applied (`bot`, `pet`, …) is a
 * description, not moderation.
 */
const SELF_LABELS: ReadonlySet<string> = new Set([
	'porn',
	'sexual',
	'nudity',
	'graphic-media',
	'gore',
	'nsfl'
]);

/** The account an AT URI or DID names. */
function subjectDid(uri: unknown): string | undefined {
	if (typeof uri !== 'string') return undefined;
	return uri.startsWith('at://') ? uri.slice(5).split('/')[0] : uri;
}

/**
 * Whether a label asks for content to be hidden or warned about. Labels from a moderation
 * service always do. Self-applied ones do when they are system labels (`!no-unauthenticated`,
 * `!hide`, …) or one of the known content warnings.
 */
function isModerating(label: unknown, inRecord: boolean): boolean {
	if (!label || typeof label !== 'object') return false;
	const { neg, val, src, uri } = label as Record<string, unknown>;
	if (neg) return false;
	// A record's own `{ values: [{ val }] }` is always self-applied. In a view, a label is
	// self-applied when its source is the account it is about; one without a source counts as
	// a moderation service's.
	const self = inRecord || (typeof src === 'string' && src === subjectDid(uri));
	if (!self) return true;
	return typeof val !== 'string' || val.startsWith('!') || SELF_LABELS.has(val);
}

/**
 * Whether an AppView view carries a moderation label anywhere: for a post, on the post, its
 * author, or anything it embeds (a quoted post and its author, at any depth). Apps without the
 * viewer's moderation preferences can use it to leave such content out. Pass a single post
 * view, not a thread: a thread's replies would count too.
 *
 * Labels an account gives itself that are not about moderation, such as `bot`, do not count.
 */
export function hasModerationLabel(value: unknown, depth = 0): boolean {
	if (!value || typeof value !== 'object') return false;
	// Deeper than any real view nests: treat as labeled rather than render it unchecked.
	if (depth > 12) return true;
	if (Array.isArray(value)) return value.some((item) => hasModerationLabel(item, depth + 1));
	const { labels } = value as { labels?: unknown };
	// Views list labels; records self-label with `{ values: [...] }`.
	const inRecord = !Array.isArray(labels);
	const list = inRecord ? (labels as { values?: unknown })?.values : labels;
	if (Array.isArray(list) && list.some((label) => isModerating(label, inRecord))) return true;
	return Object.entries(value).some(
		([key, child]) => key !== 'labels' && hasModerationLabel(child, depth + 1)
	);
}

/** Convert record-view variants without mistaking blocked authors or starter packs for posts. */
function recordEmbed(record: RecordView, depth: number): PostEmbed {
	const type = record.$type;
	if (record.blocked || type === 'app.bsky.embed.record#viewBlocked')
		return { type: 'quote', unavailable: true, reason: 'blocked' };
	if (record.detached || type === 'app.bsky.embed.record#viewDetached')
		return { type: 'quote', unavailable: true, reason: 'detached' };
	if (record.notFound || type === 'app.bsky.embed.record#viewNotFound')
		return { type: 'quote', unavailable: true };

	const kind = {
		'app.bsky.feed.defs#generatorView': 'feed',
		'app.bsky.graph.defs#listView': 'list',
		'app.bsky.graph.defs#starterPackViewBasic': 'starter-pack',
		'app.bsky.labeler.defs#labelerView': 'labeler'
	} as const;
	const recordKind = Object.hasOwn(kind, type ?? '') ? kind[type as keyof typeof kind] : undefined;
	if (recordKind) {
		const match = /^at:\/\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(record.uri ?? '');
		if (!match) return { type: 'unsupported' };
		const [, actor, , rkey] = match;
		if (!isActorIdentifier(actor) || !isRecordKey(rkey)) return { type: 'unsupported' };
		const details = record.record as { name?: unknown; description?: unknown } | undefined;
		const profile = blueskyProfileUrl(actor);
		const href =
			recordKind === 'starter-pack'
				? `https://bsky.app/starter-pack/${actor}/${encodeURIComponent(rkey)}`
				: recordKind === 'labeler'
					? profile
					: `${profile}/${recordKind === 'feed' ? 'feed' : 'lists'}/${encodeURIComponent(rkey)}`;
		return {
			type: 'record',
			kind: recordKind,
			href,
			title:
				record.displayName ||
				record.name ||
				(typeof details?.name === 'string' && details.name) ||
				record.creator?.displayName ||
				record.creator?.handle ||
				'Untitled',
			description:
				record.description ||
				(typeof details?.description === 'string' ? details.description : undefined),
			image: record.avatar || (recordKind === 'labeler' ? record.creator?.avatar : undefined),
			handle: record.creator?.handle
		};
	}
	if (
		record.uri &&
		record.author?.handle &&
		depth < 3 &&
		(!type || type === 'app.bsky.embed.record#viewRecord')
	) {
		return {
			type: 'quote',
			post: blueskyPostToPostData(
				{
					...record,
					uri: record.uri,
					author: { ...record.author, handle: record.author.handle },
					record: record.record as PostRecord | undefined
				},
				depth + 1
			)
		};
	}
	return type && type !== 'app.bsky.embed.record#viewRecord'
		? { type: 'unsupported' }
		: { type: 'quote', unavailable: true };
}

export function blueskyPostToPostData(post: BlueskyPostView, depth = 0): PostData {
	const record = post.record ?? post.value;
	const result: PostData = {
		uri: post.uri,
		href: `${blueskyProfileUrl(post.author.did)}/post/${encodeURIComponent(post.uri.split('/').at(-1) ?? '')}`,
		author: {
			did: post.author.did,
			handle: post.author.handle,
			name: post.author.displayName || post.author.handle,
			avatar: post.author.avatar
		},
		text: record?.text ?? '',
		facets: record?.facets,
		createdAt: record?.createdAt,
		replyCount: post.replyCount,
		repostCount: post.repostCount,
		likeCount: post.likeCount,
		embeds: []
	};
	function add(embed: BlueskyEmbedView) {
		if (embed.media) add(embed.media);
		if (embed.images) {
			result.embeds!.push({
				type: 'images',
				images: embed.images.map((image) => ({
					src: image.thumb,
					fullsize: image.fullsize,
					alt: image.alt,
					...image.aspectRatio
				}))
			});
		} else if (embed.items) {
			const images = embed.items.filter(
				(item) =>
					item.thumbnail && (!item.$type || item.$type === 'app.bsky.embed.gallery#viewImage')
			);
			if (images.length)
				result.embeds!.push({
					type: 'images',
					images: images.map((image) => ({
						src: image.thumbnail!,
						fullsize: image.fullsize,
						alt: image.alt ?? '',
						...image.aspectRatio
					}))
				});
			if (images.length !== embed.items.length) result.embeds!.push({ type: 'unsupported' });
		} else if (embed.external) {
			result.embeds!.push({
				type: 'external',
				uri: embed.external.uri,
				title: embed.external.title,
				description: embed.external.description,
				image: embed.external.thumb
			});
		} else if (embed.playlist) {
			result.embeds!.push({
				type: 'video',
				playlist: embed.playlist,
				poster: embed.thumbnail,
				alt: embed.alt,
				aspectRatio:
					embed.aspectRatio?.width && embed.aspectRatio.height
						? embed.aspectRatio.width / embed.aspectRatio.height
						: undefined,
				gif: embed.presentation === 'gif' || undefined
			});
		} else if (!embed.record && !embed.media) {
			result.embeds!.push({ type: 'unsupported' });
		}
		if (embed.record) {
			// recordWithMedia wraps an embed.record#view; a plain record embed does not.
			const quote =
				embed.record.$type === 'app.bsky.embed.record#view' ||
				(!embed.record.uri && embed.record.record)
					? (embed.record.record as RecordView | undefined)
					: embed.record;
			result.embeds!.push(quote ? recordEmbed(quote, depth) : { type: 'quote', unavailable: true });
		}
	}
	for (const embed of post.embeds ?? (post.embed ? [post.embed] : [])) add(embed);
	return result;
}
