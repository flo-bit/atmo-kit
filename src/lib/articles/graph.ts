import {
	isCanonicalResourceUri,
	parseCanonicalResourceUri,
	type CanonicalResourceUri
} from '@atcute/lexicons/syntax';
import type {
	SiteStandardGraphRecommend,
	SiteStandardGraphSubscription
} from '@atcute/standard-site';
import {
	checkViewer,
	deleteMatching,
	recordKey,
	scan,
	type ListedRecord,
	type ViewerRecords
} from '../viewer-records.js';
import { DOCUMENT_COLLECTION, PUBLICATION_COLLECTION } from './records.js';

export const SUBSCRIPTION_COLLECTION = 'site.standard.graph.subscription';
export const RECOMMEND_COLLECTION = 'site.standard.graph.recommend';
const graphs = {
	publication: { collection: SUBSCRIPTION_COLLECTION, target: PUBLICATION_COLLECTION },
	document: { collection: RECOMMEND_COLLECTION, target: DOCUMENT_COLLECTION }
};
export type ArticleGraphField = keyof typeof graphs;
export type ArticleGraphAdapter = ViewerRecords<
	SiteStandardGraphRecommend.Main | SiteStandardGraphSubscription.Main
>;
type Entry = { rkey: string; cid?: string };

export function validArticleSubject(
	uri: string,
	field: ArticleGraphField
): uri is CanonicalResourceUri {
	return (
		isCanonicalResourceUri(uri) &&
		parseCanonicalResourceUri(uri).collection === graphs[field].target
	);
}
function subjectOf(value: unknown, field: ArticleGraphField) {
	return (value as Partial<Record<ArticleGraphField, unknown>> | null)?.[field];
}

/** A subscription or recommendation can have several keys, including from other clients. */
export function articleGraphBySubject(
	records: ListedRecord[],
	did: string,
	field: ArticleGraphField
) {
	const found = new Map<string, Entry[]>();
	for (const { uri, cid, value } of records) {
		const subject = subjectOf(value, field);
		if (typeof subject !== 'string' || !validArticleSubject(subject, field)) continue;
		const rkey = recordKey(uri, did, graphs[field].collection);
		if (!rkey) throw new Error('Could not verify your records');
		const entries = found.get(subject) ?? [];
		entries.push({ rkey, cid });
		found.set(subject, entries);
	}
	return found;
}

/** One shared, optimistic Standard.site collection for one sign-in. Errors reject. */
export class ArticleGraph {
	#records = new Map<string, Entry[]>();
	#busy = new Set<string>();
	#loading?: Promise<void>;
	#loaded = false;
	#conflict = false;
	#added: string[] = [];
	constructor(
		readonly field: ArticleGraphField,
		private readonly viewer: ArticleGraphAdapter
	) {}
	get loaded() {
		return this.viewer.current() && this.#loaded;
	}
	has(subject: string) {
		return this.viewer.current() && this.#records.has(subject);
	}
	busy(subject: string) {
		return this.viewer.current() && this.#busy.has(subject);
	}
	get subjects() {
		if (!this.viewer.current()) return [];
		const added = this.#added.filter((uri) => this.#records.has(uri));
		return [...new Set([...added, ...this.#records.keys()])];
	}
	load(force = false): Promise<void> {
		if (this.#loading) return this.#loading;
		if (this.#busy.size || (!force && this.loaded)) return Promise.resolve();
		const { viewer, field } = this;
		this.#loading = scan(viewer, graphs[field].collection)
			.then((records) => {
				checkViewer(viewer);
				this.#records = articleGraphBySubject(records, viewer.did, field);
				this.#loaded = true;
			})
			.catch((error) => {
				this.#loaded = false;
				throw error;
			})
			.finally(() => {
				this.#loading = undefined;
				if (viewer.current()) viewer.changed?.();
			});
		return this.#loading;
	}
	async set(subject: string, on: boolean) {
		const { field, viewer } = this;
		checkViewer(viewer);
		if (!validArticleSubject(subject, field)) throw new Error('Invalid article subject');
		if (this.busy(subject)) return;
		if (!this.loaded || this.#loading) await this.load();
		checkViewer(viewer);
		if (!this.loaded) throw new Error('Could not verify your records');
		if (this.busy(subject) || on === this.has(subject)) return;
		const { collection } = graphs[field];
		const repo = viewer.did;
		const left = [...(this.#records.get(subject) ?? [])];
		this.#busy.add(subject);
		try {
			if (on) {
				this.#records.set(subject, []);
				if (field === 'publication')
					this.#added = [subject, ...this.#added.filter((uri) => uri !== subject)];
				viewer.changed?.();
				checkViewer(viewer);
				const createdAt = new Date().toISOString();
				const record =
					field === 'publication'
						? ({ $type: SUBSCRIPTION_COLLECTION, publication: subject, createdAt } as const)
						: ({ $type: RECOMMEND_COLLECTION, document: subject, createdAt } as const);
				const made = await viewer.create({ repo, collection, record });
				checkViewer(viewer);
				const rkey = recordKey(made.uri, repo, collection);
				if (!rkey) throw new Error('Could not verify the saved record');
				this.#records.set(subject, [{ rkey, cid: made.cid }]);
			} else {
				this.#records.delete(subject);
				viewer.changed?.();
				while (left.length) {
					checkViewer(viewer);
					const { rkey, cid } = left[0];
					if (typeof cid === 'string' && cid)
						await viewer.delete({ repo, collection, rkey, swapRecord: cid });
					else
						await deleteMatching(
							viewer,
							collection,
							`at://${repo}/${collection}/${rkey}`,
							(value) => subjectOf(value, field) === subject
						);
					left.shift();
				}
				checkViewer(viewer);
			}
		} catch (error) {
			// A lost response isn't evidence of failure. Require a full scan before another write.
			this.#loaded = false;
			if (on) {
				this.#records.delete(subject);
				this.#added = this.#added.filter((uri) => uri !== subject);
			} else {
				this.#records.set(subject, left);
				const code = (error as { error?: string } | null)?.error;
				if (code === 'InvalidSwap' || code === 'RecordNotFound') this.#conflict = true;
			}
			throw error;
		} finally {
			this.#busy.delete(subject);
			if (viewer.current()) {
				viewer.changed?.();
				// Never refresh over another optimistic write or retry a changed key automatically.
				if (this.#conflict && !this.#busy.size) {
					this.#conflict = false;
					await this.load(true).catch(() => {}); // Keep the original write error; loaded stays false.
				}
			}
		}
	}
}
