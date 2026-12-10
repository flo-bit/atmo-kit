import { isDid } from '@atcute/lexicons/syntax';
import { appviewUrl } from '../events/atproto-helpers.js';
import { hasModerationLabel } from '../social/posts.js';
import { didDocumentUrl, pdsOf, readJson } from '../social/repository.js';
import { safeHttpUrl } from '../urls.js';
import { recordPoster } from './images.js';
import { accountHandle, mediaIdentityOf, yearOf } from './media.js';
import { normalizeRating } from './ratings.js';
import { REVIEW_COLLECTION } from './records.js';
import { reviewUri, type ReviewRef } from './links.js';
import type { ReviewCardModel, WatchActor } from './types.js';

/** A review record as an index or a PDS gives it. */
export type ReviewRecordInput = {
	uri: string;
	/** The author. */
	did: string;
	value: {
		creativeWorkType?: unknown;
		identifiers?: { tmdbId?: unknown } | null;
		rating?: unknown;
		createdAt?: unknown;
		title?: unknown;
		text?: unknown;
		containsSpoilers?: unknown;
		isRevisit?: unknown;
		poster?: unknown;
		posterUrl?: unknown;
		releaseDate?: unknown;
	};
	likesCount?: number;
	commentsCount?: number;
};

const text = (value: unknown) => (typeof value === 'string' ? value : '');

/**
 * A review card from a `social.popfeed.feed.review` record. Undefined for anything but a film or
 * show with a TMDB id. The title is empty when the record does not name it (Popfeed's own
 * records may hold only the id); the poster is the record's, from the CDN or `posterUrl`.
 */
export function reviewFromRecord(
	record: ReviewRecordInput,
	author: Partial<Omit<WatchActor, 'did'>> = {}
): ReviewCardModel | undefined {
	const media = mediaIdentityOf(record.value);
	if (!media) return undefined;
	const releaseDate = record.value.releaseDate;
	return {
		uri: record.uri,
		createdAt: text(record.value.createdAt),
		author: {
			did: record.did,
			handle: accountHandle(author.handle, record.did),
			...(author.displayName ? { displayName: author.displayName } : {}),
			...(author.avatarUrl ? { avatarUrl: author.avatarUrl } : {})
		},
		media: {
			...media,
			title: text(record.value.title),
			poster: recordPoster(record.did, record.value),
			year: yearOf(typeof releaseDate === 'string' ? releaseDate : null)
		},
		rating: normalizeRating(record.value.rating),
		isRevisit: record.value.isRevisit === true,
		text: text(record.value.text),
		containsSpoilers: record.value.containsSpoilers === true,
		likeCount: record.likesCount ?? 0,
		commentCount: record.commentsCount ?? 0
	};
}

export type LoadReviewOptions = { fetch?: typeof fetch; signal?: AbortSignal };

const FAILED = 'Could not load the review.';

async function didOf(actor: string, options: LoadReviewOptions): Promise<string | undefined> {
	if (isDid(actor)) return actor;
	const resolved = await readJson(
		`${appviewUrl()}/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(actor)}`,
		options,
		FAILED
	);
	return typeof resolved?.did === 'string' && isDid(resolved.did) ? resolved.did : undefined;
}

/** The author's public profile from the AppView; null when it has none or it cannot say. */
async function profileOf(did: string, options: LoadReviewOptions) {
	try {
		return await readJson(
			`${appviewUrl()}/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(did)}`,
			options,
			FAILED
		);
	} catch (error) {
		if (options.signal?.aborted) throw error;
		return null;
	}
}

/**
 * A review straight from its author's PDS, with the author's name and picture from the AppView
 * (see `configureAtproto`). Like and comment counts are 0: a record holds none.
 *
 * Resolves to null when there is no such review, when it is not about a film or show, names no
 * title, or when the author's profile carries a moderation label; throws when that could not be
 * found out. It contacts the DID directory, the author's PDS and the AppView with `fetch`.
 */
export async function loadWatchReview(
	ref: ReviewRef,
	options: LoadReviewOptions = {}
): Promise<ReviewCardModel | null> {
	const did = await didOf(ref.actor, options);
	if (!did) return null;
	const documentUrl = didDocumentUrl(did);
	if (!documentUrl) return null;
	const [document, profile] = await Promise.all([
		readJson(documentUrl, options, FAILED),
		profileOf(did, options)
	]);
	const pds = pdsOf(document, did);
	if (!pds || hasModerationLabel({ labels: profile?.labels })) return null;
	const record = await readJson(
		`${pds}/xrpc/com.atproto.repo.getRecord?repo=${encodeURIComponent(did)}&collection=${REVIEW_COLLECTION}&rkey=${encodeURIComponent(ref.rkey)}`,
		options,
		FAILED
	);
	const value = record?.value as ReviewRecordInput['value'] & { $type?: unknown };
	if (!value || typeof value !== 'object' || value.$type !== REVIEW_COLLECTION) return null;
	const sameAccount = profile?.did === did;
	const string = (key: string) =>
		sameAccount && typeof profile[key] === 'string' && profile[key] ? profile[key] : undefined;
	const review = reviewFromRecord(
		{ uri: reviewUri(did, ref.rkey), did, value },
		{
			handle: string('handle'),
			displayName: string('displayName'),
			avatarUrl: safeHttpUrl(string('avatar'))
		}
	);
	return review?.media.title.trim() ? review : null;
}
