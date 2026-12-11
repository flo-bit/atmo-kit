import { describe, expect, it, vi } from 'vitest';
import {
	LIST_COLLECTION,
	LIST_ITEM_COLLECTION,
	REVIEW_COLLECTION,
	buildListItemRecord,
	buildReviewRecord,
	isWatchedMarker,
	planRating,
	planWatchlist,
	resolveWatchlist,
	watchedItemDates,
	type PopfeedBlob,
	type PopfeedList,
	type PopfeedListItem,
	type PopfeedReview,
	type WatchRecord
} from '../lib/watch-data.js';

const did = 'did:plc:me';
const other = 'did:plc:them';
const now = Date.parse('2026-12-07T15:30:00.000Z');
const today = '2026-12-07';
const date = '2026-11-02T12:00:00.000Z';
const media = { creativeWorkType: 'movie' as const, tmdbId: 603 };
const show = { ...media, creativeWorkType: 'tv_show' as const };
const metadata = {
	title: 'The Matrix',
	backdrop: { source: 'tmdb' as const, path: '/back.jpg' },
	genres: ['Action'],
	imdbId: 'tt0133093',
	releaseDate: '1999-03-31',
	mainCredit: 'Lana Wachowski',
	mainCreditRole: 'director' as const
};
const poster: PopfeedBlob = {
	$type: 'blob',
	ref: { $link: 'cid' },
	size: 20,
	mimeType: 'image/jpeg'
};
const posterUrl = 'https://image.tmdb.org/t/p/w500/poster.jpg';
const input = {
	did,
	now,
	media,
	lists: [],
	items: [],
	reviews: [],
	today,
	rating: 7,
	selected: true
};
function record<T extends { $type: string }>(key: string, value: T, owner = did): WatchRecord<T> {
	return { uri: `at://${owner}/${value.$type}/${key}`, cid: `cid-${key}`, value };
}
const list = (key: string, listType?: string, name = 'Watchlist', owner = did) =>
	record<PopfeedList>(key, { $type: LIST_COLLECTION, name, listType, createdAt: date }, owner);
const item = (
	key: string,
	parent: WatchRecord<PopfeedList>,
	fields: Partial<PopfeedListItem> = {},
	owner = did
) =>
	record<PopfeedListItem>(
		key,
		{
			$type: LIST_ITEM_COLLECTION,
			identifiers: { tmdbId: '603' },
			creativeWorkType: 'movie',
			listUri: parent.uri,
			addedAt: date,
			...fields
		},
		owner
	);
const review = (key: string, fields: Partial<PopfeedReview> = {}, owner = did) =>
	record<PopfeedReview>(
		key,
		{
			$type: REVIEW_COLLECTION,
			identifiers: { tmdbId: '603' },
			creativeWorkType: 'movie',
			rating: 6,
			createdAt: date,
			...fields
		},
		owner
	);
const watched = list('w', 'watched', 'Watched Movies');
const marker = item('marker', watched, { completedAt: date });
const log = item('log', watched, {
	...watchedItemDates('2026-12-01T10:00:00Z', 'log', now),
	poster
});

describe('title-page stars', () => {
	it('creates a review and a matching marker, using local today and the real time on the UTC day', () => {
		const plan = planRating({ ...input, media: { ...media, posterUrl } });
		const createdAt = new Date(now).toISOString();
		expect(plan.uploadPosterUrl).toBe(posterUrl);
		expect(plan.review).toEqual({
			createdAt,
			rating: 7,
			text: '',
			containsSpoilers: false,
			isRevisit: false
		});
		expect(plan.watched).toEqual({
			list: {
				$type: LIST_COLLECTION,
				listType: 'watched',
				name: 'Watched Movies',
				createdAt,
				ordered: false,
				tags: []
			},
			addedAt: createdAt,
			completedAt: createdAt
		});
		const tv = planRating({ ...input, media: show, today: '2026-12-08' });
		expect(tv.review?.createdAt).toBe('2026-12-08T12:00:00.000Z');
		expect(tv.watched?.list).toMatchObject({ name: 'Watched Shows' });
	});

	it('edits in place preserving time, review text, facets, flags, artwork and extensions', () => {
		const existing = {
			...review('r').value,
			identifiers: { tmdbId: '603', tmdbTvSeriesId: 'x' },
			text: 'Again!',
			containsSpoilers: true,
			isRevisit: true,
			tags: ['fav'],
			facets: [{ index: { byteStart: 0, byteEnd: 1 }, features: [] }],
			poster,
			posterUrl,
			extra: 1
		};
		const target = record('r', existing);
		const plan = planRating({ ...input, reviews: [target], media: { ...media, posterUrl } });
		expect(plan.target).toBe(target);
		expect(plan.poster).toBe(poster);
		expect(plan.watched).toBeUndefined();
		expect(plan.remove).toEqual([]);
		const result = buildReviewRecord({ media, metadata, existing, log: plan.review! });
		expect(result).toMatchObject({
			...existing,
			identifiers: { ...existing.identifiers, imdbId: metadata.imdbId },
			rating: 7,
			title: metadata.title,
			mainCredit: metadata.mainCredit,
			mainCreditRole: 'director',
			releaseDate: metadata.releaseDate,
			backdropUrl: 'https://image.tmdb.org/t/p/original/back.jpg'
		});
		expect(existing.rating).toBe(6);
		expect(
			planRating({ ...input, reviews: [target], media: { ...media, posterUrl: 'new' } })
				.uploadPosterUrl
		).toBe('new');
	});

	it('sets on the latest entry but clears the latest rated one without losing text', () => {
		const current = review('b', { text: 'Words' });
		const newest = review('c', {
			rating: 0,
			createdAt: new Date(now).toISOString(),
			text: 'Later'
		});
		const reviews = [newest, current, review('a'), review('d', { rating: 11 })];
		expect(planRating({ ...input, reviews }).target).toBe(newest);
		expect(planRating({ ...input, reviews, rating: 0 })).toMatchObject({
			target: current,
			review: { rating: 0, text: 'Words', createdAt: date },
			remove: []
		});
		expect(planRating({ ...input, reviews: [newest], rating: 0 })).toEqual({ remove: [] });
	});

	it('replaces a blank review with an unrated diary log, cleaning markers but not other logs', () => {
		const target = review('r', { text: '  ', poster });
		const plan = planRating({
			...input,
			rating: 0,
			reviews: [target],
			lists: [watched],
			items: [marker, log, item('other', watched, {}, other)]
		});
		expect(plan.review).toBeUndefined();
		expect(plan.poster).toBe(poster);
		expect(plan.remove).toEqual([marker, target]);
		expect(plan.watched?.list).toBe(watched);
		const { addedAt, completedAt } = plan.watched!;
		expect(
			buildListItemRecord({
				media,
				metadata,
				listUri: watched.uri,
				listType: 'watched',
				addedAt,
				completedAt,
				poster
			})
		).toMatchObject({
			status: '#finished',
			completedAt: date,
			addedAt: new Date(now).toISOString(),
			poster
		});
	});

	it('promotes only an unrated log, never a marker, and never duplicates the marker', () => {
		const state = { ...input, lists: [watched], items: [marker] };
		const first = planRating(state);
		expect(first.target).toBeUndefined();
		expect(first.watched).toBeUndefined();
		const plan = planRating({ ...state, items: [log, marker], reviews: [review('r')] });
		expect(plan).toMatchObject({
			target: log,
			poster,
			review: { createdAt: log.value.completedAt },
			remove: [log]
		});
		expect(plan.watched).toBeUndefined();
		expect(isWatchedMarker(watchedItemDates(new Date(now).toISOString(), 'log', now))).toBe(false);
		expect(isWatchedMarker({ addedAt: date })).toBe(true);
	});

	it('ignores another owner, collection, work type or id; rejects invalid star inputs', () => {
		const reviews = [
			review('x', {}, other),
			{ ...review('bad'), uri: watched.uri },
			review('tv', { creativeWorkType: 'tv_show' }),
			review('y', { identifiers: { tmdbId: '604' } })
		];
		expect(planRating({ ...input, reviews, rating: 0 })).toEqual({ remove: [] });
		for (const rating of [-1, 1.5, 11, NaN])
			expect(() => planRating({ ...input, rating })).toThrow(RangeError);
	});
});

const movieList = list('m', 'movie_watchlist');
const tvList = list('t', 'tv_show_watchlist');
const generic = list('g', 'watchlist');
const legacy = list('a', undefined, 'My WATCHLIST');
const lists = [legacy, generic, tvList, movieList];

describe('watchlist writes', () => {
	it('prefers typed, generic, then untyped by name; never adds watched dates', () => {
		expect(planWatchlist({ ...input, lists })).toEqual({ kind: 'add', list: movieList });
		expect(planWatchlist({ ...input, lists, media: show })).toEqual({ kind: 'add', list: tvList });
		expect(planWatchlist({ ...input, lists: [legacy, generic] })).toEqual({
			kind: 'add',
			list: generic
		});
		expect(planWatchlist({ ...input, lists: [legacy] })).toEqual({ kind: 'add', list: legacy });
		const value = buildListItemRecord({
			media: { ...media, posterUrl },
			metadata,
			listUri: movieList.uri,
			listType: movieList.value.listType,
			addedAt: date,
			poster
		});
		expect(value).toMatchObject({
			$type: LIST_ITEM_COLLECTION,
			identifiers: { tmdbId: '603', imdbId: metadata.imdbId },
			poster,
			posterUrl,
			addedAt: date,
			listType: 'movie_watchlist'
		});
		expect(value).not.toHaveProperty('completedAt');
		expect(value).not.toHaveProperty('status');
	});

	it('adds once; removes all owned duplicates across compatible lists with their CIDs', () => {
		const matches = [item('a', generic), item('b', generic), item('c', legacy)];
		const foreign = list('foreign', 'movie_watchlist', 'Watchlist', other);
		const ignored = [
			item('d', movieList, {}, other),
			item('e', foreign),
			item('f', tvList),
			item('g', generic, { creativeWorkType: 'tv_show' }),
			item('h', generic, { identifiers: { tmdbId: '4' } }),
			marker
		];
		const state = {
			...input,
			lists: [...lists, foreign, watched],
			items: [...matches, ...ignored]
		};
		expect(planWatchlist(state)).toEqual({ kind: 'none' });
		expect(planWatchlist({ ...state, selected: false })).toEqual({
			kind: 'remove',
			items: matches
		});
		expect(planWatchlist({ ...state, selected: false, items: ignored })).toEqual({ kind: 'none' });
	});

	it('does not create on removal or reuse the other type, foreign or user-defined list', () => {
		expect(planWatchlist({ ...input, selected: false })).toEqual({ kind: 'none' });
		expect(
			planWatchlist({
				...input,
				media: show,
				lists: [movieList, list('c', 'default'), list('f', 'watchlist', 'Watchlist', other)]
			})
		).toEqual({
			kind: 'create',
			record: {
				$type: LIST_COLLECTION,
				name: 'Show Watchlist',
				listType: 'tv_show_watchlist',
				ordered: false,
				createdAt: new Date(now).toISOString(),
				tags: []
			}
		});
	});

	it('uses known lists without I/O and checks again immediately before creating', async () => {
		const create = vi.fn();
		const load = vi.fn(async () => ({ lists, items: [item('x', generic)] }));
		expect(await resolveWatchlist({ ...input, lists, load, create })).toEqual({
			kind: 'add',
			list: movieList
		});
		expect(load).not.toHaveBeenCalled();
		expect(await resolveWatchlist({ ...input, load, create })).toEqual({ kind: 'none' });
		expect(create).not.toHaveBeenCalled();
	});

	it('settles concurrent creates on the oldest typed list and needs no more creates on retry', async () => {
		const repo: WatchRecord<PopfeedList>[] = [];
		const load = async () => ({ lists: [...repo], items: [] });
		const run = (key: string) =>
			resolveWatchlist({
				...input,
				load,
				create: async (value) => {
					const created = record(key, value);
					repo.push(created);
					return created;
				}
			});
		const [a, b] = await Promise.all([run('m'), run('k')]);
		expect(a).toEqual({ kind: 'add', list: repo[1] });
		expect(b).toEqual(a);
		expect(await run('z')).toEqual(a);
		expect(repo).toHaveLength(2);
	});

	it('distinguishes confirmed absence from failed reads before and after create', async () => {
		const create = vi.fn(async () => movieList);
		const load = vi.fn(async () => {
			throw new Error('offline');
		});
		await expect(resolveWatchlist({ ...input, load, create })).rejects.toThrow('offline');
		expect(create).not.toHaveBeenCalled();
		await expect(
			resolveWatchlist({
				...input,
				load: vi.fn().mockResolvedValueOnce(input).mockRejectedValueOnce(new Error('offline')),
				create
			})
		).rejects.toThrow('offline');
		expect(await resolveWatchlist({ ...input, load: async () => input, create })).toEqual({
			kind: 'add',
			list: movieList
		});
		await expect(
			resolveWatchlist({
				...input,
				load: async () => input,
				create: async () => list('x', 'movie_watchlist', 'Watchlist', other)
			})
		).rejects.toThrow('Invalid created watchlist');
	});
});
