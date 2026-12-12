import { isCanonicalResourceUri, parseCanonicalResourceUri } from '@atcute/lexicons/syntax';
import { defaultWatchedListName, isWatchedList, isWatchlist } from './lists.js';
import { isWatchedMarker, watchedItemDates, type LogInput, type LogMedia } from './log-records.js';
import { MAX_RATING } from './ratings.js';
import {
	LIST_COLLECTION,
	LIST_ITEM_COLLECTION,
	REVIEW_COLLECTION,
	type PopfeedBlob,
	type PopfeedList,
	type PopfeedListItem,
	type PopfeedReview
} from './records.js';
import type { MediaIdentity } from './types.js';

/** Full, validated repository records. Keep uri and cid for conditional puts/deletes. */
export type WatchRecord<T> = { uri: string; cid: string; value: T };
type List = WatchRecord<PopfeedList>;
type Item = WatchRecord<PopfeedListItem>;
type Review = WatchRecord<PopfeedReview>;
type Memberships = { lists: readonly List[]; items: readonly Item[] };
type Context = { did: string; media: LogMedia; now: number };

function owned(record: List | Item | Review, did: string, collection: string) {
	if (record.value.$type !== collection || !isCanonicalResourceUri(record.uri)) return false;
	const parsed = parseCanonicalResourceUri(record.uri);
	if (parsed.repo !== did || parsed.collection !== collection) return false;
	if (!record.cid) throw new Error('Missing record CID');
	return true;
}

function matches(value: PopfeedListItem | PopfeedReview, media: MediaIdentity) {
	return (
		value.creativeWorkType === media.creativeWorkType &&
		value.identifiers?.tmdbId === String(media.tmdbId)
	);
}

function memberships({ did, media, lists, items }: Context & Memberships) {
	// Same repo and collection: URI order is rkey order (oldest TID first).
	const own = lists
		.filter((list) => owned(list, did, LIST_COLLECTION) && typeof list.value.name === 'string')
		.sort((a, b) => (a.uri < b.uri ? -1 : a.uri > b.uri ? 1 : 0));
	const matching = items.filter(
		(item) => owned(item, did, LIST_ITEM_COLLECTION) && matches(item.value, media)
	);
	return { lists: own, items: matching };
}

function newList(name: string, listType: string, now: number): PopfeedList {
	return {
		$type: LIST_COLLECTION,
		name,
		listType,
		createdAt: new Date(now).toISOString(),
		ordered: false,
		tags: []
	};
}

// Allowlist what the builders can transfer or safely replace. Unknown record fields may
// be another client's user data, so they rule out automatic removal or conversion.
const mediaKeys = [
	'$type',
	'creativeWorkType',
	'identifiers',
	'title',
	'genres',
	'poster',
	'posterUrl',
	'backdrop',
	'backdropUrl',
	'releaseDate',
	'mainCredit',
	'mainCreditRole'
];
// A discarded marker, unlike the conversion target, contributes no IDs to the new record.
const markerIdentifierKeys = new Set([
	'$type',
	'tmdbId',
	'tmdbTvSeriesId',
	'imdbId',
	'seasonNumber',
	'episodeNumber',
	'igdbId',
	'isbn10',
	'isbn13',
	'asin',
	'mbReleaseId',
	'parentMbReleaseId',
	'mbId',
	'other'
]);
const reviewKeys = new Set([
	...mediaKeys,
	'createdAt',
	'rating',
	'text',
	'tags',
	'facets',
	'containsSpoilers',
	'isRevisit'
]);
const itemKeys = new Set([
	...mediaKeys,
	'listUri',
	'listType',
	'addedAt',
	'completedAt',
	'status',
	'description',
	'watchedEpisodes'
]);

function bareRating(value: PopfeedReview) {
	return (
		!value.text?.trim() &&
		!value.tags?.length &&
		!value.facets?.length &&
		!value.containsSpoilers &&
		!value.isRevisit &&
		Object.keys(value).every((key) => reviewKeys.has(key))
	);
}

function plainItem(value: PopfeedListItem) {
	return (
		!value.description &&
		!value.watchedEpisodes?.length &&
		Object.keys(value).every((key) => itemKeys.has(key))
	);
}

function watchedType(type: string | undefined, media: MediaIdentity) {
	return (
		!type ||
		type === 'watched' ||
		type === (media.creativeWorkType === 'movie' ? 'watched_movies' : 'watched_tv_shows')
	);
}

function plainWatch(value: PopfeedListItem, media: MediaIdentity) {
	return (
		watchedType(value.listType, media) &&
		(!value.status || value.status === '#finished') &&
		plainItem(value)
	);
}

export type WatchlistPlan =
	| { kind: 'none' }
	| { kind: 'conflict'; reason: 'item-data' | 'list-changed' }
	| { kind: 'remove'; items: Item[] }
	| { kind: 'add'; list: List }
	| { kind: 'create'; record: PopfeedList };

/** Check membership across all compatible lists, not just the preferred destination. */
export function planWatchlist(input: Context & Memberships & { selected: boolean }): WatchlistPlan {
	const { lists, items } = memberships(input);
	const movie = input.media.creativeWorkType === 'movie';
	const type = movie ? 'movie_watchlist' : 'tv_show_watchlist';
	const other = movie ? 'tv_show_watchlist' : 'movie_watchlist';
	const candidates = lists.filter(({ value }) => isWatchlist(value) && value.listType !== other);
	const uris = new Set(candidates.map((list) => list.uri));
	const found = items.filter((item) => uris.has(item.value.listUri));
	if (!input.selected) {
		if (found.some(({ value }) => !plainItem(value) || value.completedAt || value.status)) {
			return { kind: 'conflict', reason: 'item-data' };
		}
		return found.length ? { kind: 'remove', items: found } : { kind: 'none' };
	}
	if (found.length) return { kind: 'none' };
	const list =
		candidates.find(({ value }) => value.listType === type) ??
		candidates.find(({ value }) => value.listType === 'watchlist') ??
		candidates[0];
	return list
		? { kind: 'add', list }
		: { kind: 'create', record: newList(movie ? 'Watchlist' : 'Show Watchlist', type, input.now) };
}

/** On a missing watchlist, check again before and after creation. Never swallow a failed read. */
export async function resolveWatchlist(
	input: Context &
		Memberships & {
			load: () => Promise<Memberships>;
			create: (value: PopfeedList) => Promise<List>;
		}
): Promise<Extract<WatchlistPlan, { kind: 'add' | 'none' | 'conflict' }>> {
	const check = (snapshot: Memberships) =>
		planWatchlist({ ...input, lists: snapshot.lists, items: snapshot.items, selected: true });
	let plan = check(input);
	if (plan.kind === 'create') plan = check(await input.load());
	if (plan.kind === 'create') {
		const created = await input.create(plan.record);
		if (
			!owned(created, input.did, LIST_COLLECTION) ||
			created.value.listType !== plan.record.listType
		)
			throw new Error('Invalid created watchlist');
		// The authoritative read wins, even if the new list disappeared or changed type.
		plan = check(await input.load());
		if (plan.kind === 'create') return { kind: 'conflict', reason: 'list-changed' };
	}
	if (plan.kind === 'add' || plan.kind === 'none') return plan;
	throw new Error('Could not resolve watchlist');
}

export type RatingPlan = {
	/** Stop without writing. A conversion would discard data or use an unrelated list. */
	conflict?: 'review-data' | 'item-data' | 'list-type';
	/** Only a review target is updated in place. */
	target?: Review | Item;
	/** Reusable blob, or the URL the app needs to validate and upload instead. */
	poster?: PopfeedBlob;
	uploadPosterUrl?: string;
	review?: LogInput;
	watched?: {
		list: List | PopfeedList;
		addedAt: string;
		completedAt: string;
	};
	/** Only after successful replacement, in this order, with swapRecord. */
	remove: (Review | Item)[];
};

type RatingInput = Context &
	Memberships & {
		reviews: readonly Review[];
		rating: number;
		/** Validated calendar date in the viewer's time zone (YYYY-MM-DD). */
		today: string;
	};

function latestEntry({ did, media, rating, reviews }: RatingInput, { lists, items }: Memberships) {
	const watchedUris = new Set(
		lists
			.filter(
				({ value }) =>
					watchedType(value.listType, media) &&
					isWatchedList({ ...value, name: value.name.trim() }, media.creativeWorkType)
			)
			.map((list) => list.uri)
	);
	const entries: { target: Review | Item; date: string }[] = [];
	for (const target of reviews) {
		const { value } = target;
		if (
			!owned(target, did, REVIEW_COLLECTION) ||
			!matches(value, media) ||
			typeof value.createdAt !== 'string'
		)
			continue;
		if (
			!rating &&
			!(Number.isInteger(value.rating) && value.rating > 0 && value.rating <= MAX_RATING)
		)
			continue;
		entries.push({ target, date: value.createdAt });
	}
	if (rating) {
		for (const target of items) {
			const { value } = target;
			if (
				watchedUris.has(value.listUri) &&
				!isWatchedMarker(value) &&
				typeof value.completedAt === 'string'
			)
				entries.push({ target, date: value.completedAt });
		}
	}
	entries.sort(
		(a, b) =>
			(Date.parse(b.date) || 0) - (Date.parse(a.date) || 0) ||
			(a.target.uri < b.target.uri ? 1 : a.target.uri > b.target.uri ? -1 : 0)
	);
	return entries[0];
}

/** Title-page stars: set on the newest diary entry; clear only the newest rated one. */
export function planRating(input: RatingInput): RatingPlan {
	const { media, rating, now, today } = input;
	if (!Number.isInteger(rating) || rating < 0 || rating > MAX_RATING) {
		throw new RangeError('Invalid rating');
	}
	const { lists, items } = memberships(input);
	const latest = latestEntry(input, { lists, items });
	const target = latest?.target;
	if (!target && !rating) return { remove: [] };
	const current = new Date(now).toISOString();
	const createdAt =
		latest?.date ?? (current.slice(0, 10) === today ? current : `${today}T12:00:00.000Z`);
	const existing = target?.value.$type === REVIEW_COLLECTION ? target.value : undefined;
	const text = typeof existing?.text === 'string' ? existing.text : '';
	const writesReview = rating > 0 || !!text.trim();
	if (existing && !writesReview && !bareRating(existing)) {
		return { conflict: 'review-data', remove: [] };
	}
	if (target?.value.$type === LIST_ITEM_COLLECTION && !plainWatch(target.value, media)) {
		return { conflict: 'item-data', remove: [] };
	}
	const plan: RatingPlan = { target, remove: [] };
	if (
		writesReview &&
		media.posterUrl &&
		(!target?.value.poster || target.value.posterUrl !== media.posterUrl)
	) {
		plan.uploadPosterUrl = media.posterUrl;
	} else if (target?.value.poster) {
		plan.poster = target.value.poster;
	}
	if (writesReview) {
		plan.review = {
			createdAt,
			rating,
			text,
			containsSpoilers: existing?.containsSpoilers === true,
			isRevisit: existing?.isRevisit === true
		};
		if (target) {
			if (!existing) plan.remove.push(target);
			return plan;
		}
	}

	// Unlike the watched toggle, Watch's log writer finds the exact default name.
	const name = defaultWatchedListName(media.creativeWorkType);
	const named = lists.filter(({ value }) => value.name.trim() === name);
	const list = named.find(({ value }) => watchedType(value.listType, media));
	if (!list && named.length) return { conflict: 'list-type', remove: [] };
	const inList = list ? items.filter(({ value }) => value.listUri === list.uri) : [];
	if (!target && inList.length) return plan;
	plan.watched = {
		list: list ?? newList(name, 'watched', now),
		...watchedItemDates(createdAt, target ? 'log' : 'marker', now)
	};
	if (target) {
		const markers = inList.filter(
			({ value }) =>
				isWatchedMarker(value) &&
				plainWatch(value, media) &&
				Object.keys(value.identifiers).every((key) => markerIdentifierKeys.has(key))
		);
		plan.remove.push(...markers, target);
	}
	return plan;
}
