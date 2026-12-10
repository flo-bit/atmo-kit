import { isDid } from '@atcute/lexicons/syntax';
import { appviewUrl } from '../events/atproto-helpers.js';
import { hasModerationLabel } from '../social/posts.js';
import { didDocumentUrl, pdsOf, readJson, withTimeout } from '../social/repository.js';
import { safeHttpUrl } from '../urls.js';
import { recordPoster } from './images.js';
import { accountHandle, mediaIdentityOf, yearOf } from './media.js';
import { normalizeRating } from './ratings.js';
import { REVIEW_COLLECTION } from './records.js';
import { reviewUri, WATCH_ORIGIN, type ReviewRef } from './links.js';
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
	} | null;
	likesCount?: number;
	commentsCount?: number;
};

const text = (value: unknown) => (typeof value === 'string' ? value : '');

/**
 * A review card from a `social.popfeed.feed.review` record. Undefined for anything but a film or
 * show with a TMDB id. The title is empty when the record does not name it (Popfeed's own
 * records may hold only the id); the poster is the record's, from the CDN or TMDB.
 */
export function reviewFromRecord(
	record: ReviewRecordInput,
	author: Partial<Omit<WatchActor, 'did'>> = {}
): ReviewCardModel | undefined {
	const value = record.value ?? {};
	const media = mediaIdentityOf(value);
	if (!media) return undefined;
	const releaseDate = value.releaseDate;
	return {
		uri: record.uri,
		createdAt: text(value.createdAt),
		author: {
			did: record.did,
			handle: accountHandle(author.handle, record.did),
			...(author.displayName ? { displayName: author.displayName } : {}),
			...(author.avatarUrl ? { avatarUrl: author.avatarUrl } : {})
		},
		media: {
			...media,
			title: text(value.title),
			poster: recordPoster(record.did, value),
			year: yearOf(typeof releaseDate === 'string' ? releaseDate : null)
		},
		rating: normalizeRating(value.rating),
		isRevisit: value.isRevisit === true,
		text: text(value.text),
		containsSpoilers: value.containsSpoilers === true,
		likeCount: record.likesCount ?? 0,
		commentCount: record.commentsCount ?? 0
	};
}

export type LoadReviewOptions = {
	fetch?: typeof fetch;
	signal?: AbortSignal;
	/** How long the whole review may take, in milliseconds. Defaults to 3000. */
	timeout?: number;
};

type ReadOptions = { fetch?: typeof fetch; signal: AbortSignal };
type Json = Record<string, unknown>;

const FAILED = 'Could not load the review.';

/** atmo.watch's public index of reviews: CORS-enabled, so browsers can read it. */
const INDEX_URL = `${WATCH_ORIGIN}/xrpc/watch.atmo.review.getRecord`;

async function didOf(actor: string, options: ReadOptions): Promise<string | undefined> {
	if (isDid(actor)) return actor;
	const resolved = await readJson(
		`${appviewUrl()}/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(actor)}`,
		options,
		FAILED
	);
	return typeof resolved?.did === 'string' && isDid(resolved.did) ? resolved.did : undefined;
}

/**
 * The account's profile on the AppView, by DID or handle. Null when the AppView has none to give:
 * it answers 400 for a suspended, deactivated or unknown account. Throws for any other failure.
 */
const profileOf = (actor: string, options: ReadOptions) =>
	readJson(
		`${appviewUrl()}/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(actor)}`,
		options,
		FAILED
	);

/**
 * Whether the AppView lets `did`'s review be shown: it knows the account by that DID, and gives
 * it no moderation label. Anything else shows nothing: moderation fails closed.
 */
const shownBy = (profile: Json | null, did: string): profile is Json =>
	profile?.did === did && !hasModerationLabel({ labels: profile.labels });

const string = (value: unknown) => (typeof value === 'string' && value ? value : undefined);

/** The author as the AppView names them. */
const authorOf = (profile: Json) => ({
	handle: string(profile.handle),
	displayName: string(profile.displayName),
	avatarUrl: safeHttpUrl(profile.avatar)
});

/** The card for a review record, or null when there is nothing to show. */
function reviewOf(
	record: Omit<ReviewRecordInput, 'value' | 'uri'> & { rkey: string; value: unknown },
	author: Partial<Omit<WatchActor, 'did'>>
): ReviewCardModel | null {
	const value = record.value as (ReviewRecordInput['value'] & { $type?: unknown }) | undefined;
	if (!value || typeof value !== 'object' || value.$type !== REVIEW_COLLECTION) return null;
	// A record's own labels count too, e.g. a self-applied content warning.
	if (hasModerationLabel(value)) return null;
	const review = reviewFromRecord(
		{ ...record, uri: reviewUri(record.did, record.rkey), value },
		author
	);
	return review?.media.title.trim() ? review : null;
}

/**
 * A review straight from its author's PDS, with the author's name and picture from the AppView
 * (see `configureAtproto`). Like and comment counts are 0: a record holds none.
 *
 * Resolves to null when there is no such review, when it is not about a film or show or names
 * no title, when the record labels itself, and unless the AppView knows the author and gives
 * them no moderation label (a suspended account's review is not shown). Throws when that could
 * not be found out, and after `timeout`.
 *
 * It contacts the DID directory, the author's PDS (or, for a `did:web`, their own domain) and
 * the AppView: call it on the app's server, not in viewers' browsers.
 */
export function loadWatchReview(
	ref: ReviewRef,
	options: LoadReviewOptions = {}
): Promise<ReviewCardModel | null> {
	return withTimeout(options, (signal) => readFromPds(ref, { fetch: options.fetch, signal }));
}

async function readFromPds(ref: ReviewRef, options: ReadOptions) {
	const did = await didOf(ref.actor, options);
	if (!did) return null;
	const documentUrl = didDocumentUrl(did);
	if (!documentUrl) return null;
	const [document, profile] = await Promise.all([
		readJson(documentUrl, options, FAILED),
		profileOf(did, options)
	]);
	const pds = pdsOf(document, did);
	if (!pds || !shownBy(profile, did)) return null;
	const record = await readJson(
		`${pds}/xrpc/com.atproto.repo.getRecord?repo=${encodeURIComponent(did)}&collection=${REVIEW_COLLECTION}&rkey=${encodeURIComponent(ref.rkey)}`,
		options,
		FAILED
	);
	return reviewOf({ did, rkey: ref.rkey, value: record?.value }, authorOf(profile));
}

const count = (value: unknown) =>
	typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;

/**
 * A review from atmo.watch's public index, with like and comment counts and the author's name
 * as atmo.watch shows it; the AppView decides whether it may be shown. It contacts only
 * atmo.watch and the AppView, and the poster is on the image CDN or TMDB's image server: never a
 * server the author picked. So viewers' browsers can call it, and it is the review embed's
 * default.
 *
 * Resolves to null when there is no such review, when it is not about a film or show or names
 * no title, when the record labels itself, and unless the AppView knows the author and gives
 * them no moderation label. Throws when that could not be found out, and after `timeout`.
 */
export function loadAtmoWatchReview(
	ref: ReviewRef,
	options: LoadReviewOptions = {}
): Promise<ReviewCardModel | null> {
	return withTimeout(options, (signal) => readFromIndex(ref, { fetch: options.fetch, signal }));
}

async function readFromIndex(ref: ReviewRef, options: ReadOptions) {
	const [record, profile] = await Promise.all([
		readJson(
			`${INDEX_URL}?uri=${encodeURIComponent(reviewUri(ref.actor, ref.rkey))}&profiles=true`,
			options,
			FAILED
		),
		profileOf(ref.actor, options)
	]);
	const did = record?.did;
	if (
		typeof did !== 'string' ||
		!isDid(did) ||
		record?.uri !== reviewUri(did, ref.rkey) ||
		(isDid(ref.actor) && did !== ref.actor) ||
		!shownBy(profile, did)
	)
		return null;
	// atmo.watch names people by their Popfeed profile first.
	const popfeed = Array.isArray(record.profiles)
		? (record.profiles as (Json | null)[]).find(
				(entry) => entry?.did === did && entry.collection === 'social.popfeed.actor.profile'
			)
		: undefined;
	const author = authorOf(profile);
	const displayName = string((popfeed?.value as Json | undefined)?.displayName);
	return reviewOf(
		{
			did,
			rkey: ref.rkey,
			value: record.value,
			likesCount: count(record.likesCount),
			commentsCount: count(record.commentsCount)
		},
		{ ...author, displayName: displayName ?? author.displayName }
	);
}
