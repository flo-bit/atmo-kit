import { now } from '@atcute/tid';
import { checkViewer, recordKey, scan, type ViewerRecords } from '../viewer-records.js';
import { REVIEW_COLLECTION } from './records.js';
import type { ReviewCardModel } from './types.js';

export const REVIEW_LIKE_COLLECTION = 'social.popfeed.feed.like';
export type ReviewLikeRecord = {
	$type: typeof REVIEW_LIKE_COLLECTION;
	subjectUri: string;
	subjectType: 'review';
	createdAt: string;
};
export type ReviewLikeAdapter = Omit<ViewerRecords<ReviewLikeRecord>, 'get'>;
type Like = { uri: string; cid: string };

/** A ReviewCard likes adapter. Only the viewer's PDS establishes absence, never an index. */
export class ViewerReviewLikes {
	#likes = new Map<string, Like>();
	#counts = new Map<string, number>();
	#ambiguous = new Set<string>();
	#pending = new Map<string, Promise<string | null>>();
	#keys = new Map<string, string>();
	#loading?: Promise<void>;
	#ready = false;
	constructor(private readonly viewer: ReviewLikeAdapter) {}
	load() {
		return (this.#loading ??= this.#read().catch((error) => {
			this.#loading = undefined;
			throw error;
		}));
	}
	async #read() {
		const records = await scan(this.viewer, REVIEW_LIKE_COLLECTION);
		checkViewer(this.viewer);
		for (const { uri, cid, value } of records) {
			const record = value as Partial<ReviewLikeRecord> | null;
			if (record?.$type !== REVIEW_LIKE_COLLECTION || typeof record.subjectUri !== 'string')
				continue;
			const { subjectUri, subjectType } = record;
			const previous = this.#likes.get(subjectUri);
			if (
				!recordKey(uri, this.viewer.did, REVIEW_LIKE_COLLECTION) ||
				typeof cid !== 'string' ||
				!cid ||
				(subjectType !== undefined && subjectType !== 'review') ||
				(previous && (previous.uri !== uri || previous.cid !== cid))
			)
				this.#ambiguous.add(subjectUri);
			else this.#likes.set(subjectUri, { uri, cid });
		}
		this.#ready = true;
		this.viewer.changed?.();
	}
	available(review: ReviewCardModel) {
		return (
			this.viewer.current() &&
			this.#ready &&
			!this.#ambiguous.has(review.uri) &&
			!!recordKey(review.uri, review.author.did, REVIEW_COLLECTION)
		);
	}
	view(review: ReviewCardModel): ReviewCardModel {
		const available = this.available(review);
		return {
			...review,
			viewerLikeUri: available ? (this.#likes.get(review.uri)?.uri ?? null) : null,
			likeCount: available ? (this.#counts.get(review.uri) ?? review.likeCount) : review.likeCount
		};
	}
	async like(review: ReviewCardModel) {
		const created = !this.#likes.has(review.uri);
		const uri = await this.#change(review);
		if (!uri) throw new Error('Like not created');
		return { uri, created };
	}
	async unlike(review: ReviewCardModel, uri: string) {
		if (!uri || (await this.#change(review, uri))) throw new Error('Like not removed');
	}
	#change(review: ReviewCardModel, remove?: string) {
		checkViewer(this.viewer);
		const subject = review.uri;
		if (
			!this.available(review) ||
			(remove !== undefined && this.#likes.get(subject)?.uri !== remove)
		)
			throw new Error('Could not verify review like');
		const pending = this.#pending.get(subject);
		if (pending) return pending;
		const write = this.#write(review, remove).finally(() => this.#pending.delete(subject));
		this.#pending.set(subject, write);
		return write;
	}
	async #write(review: ReviewCardModel, remove?: string) {
		const subjectUri = review.uri;
		const previous = this.#likes.get(subjectUri);
		const repo = this.viewer.did;
		const collection = REVIEW_LIKE_COLLECTION;
		const count = this.#counts.get(subjectUri) ?? review.likeCount;
		if (remove !== undefined) {
			const rkey = recordKey(remove, repo, collection);
			if (!rkey || previous?.uri !== remove) throw new Error('Not your like');
			await this.viewer.delete({ repo, collection, rkey, swapRecord: previous.cid });
			checkViewer(this.viewer);
			this.#likes.delete(subjectUri);
			this.#counts.set(subjectUri, Math.max(0, count - 1));
			this.viewer.changed?.();
			return null;
		}
		if (previous) return previous.uri;
		const rkey = this.#keys.get(subjectUri) ?? now();
		this.#keys.set(subjectUri, rkey);
		const { uri, cid } = await this.viewer.create({
			repo,
			collection,
			rkey,
			record: {
				$type: collection,
				subjectUri,
				subjectType: 'review',
				createdAt: new Date().toISOString()
			}
		});
		checkViewer(this.viewer);
		if (recordKey(uri, repo, collection) !== rkey || typeof cid !== 'string' || !cid)
			throw new Error('Could not verify saved like');
		this.#keys.delete(subjectUri);
		this.#likes.set(subjectUri, { uri, cid });
		this.#counts.set(subjectUri, count + 1);
		this.viewer.changed?.();
		return uri;
	}
}
