import { describe, expect, it, vi } from 'vitest';
import { resolveLinkEmbed } from '../lib/embeds/resolve.js';
import {
	FAVORITE_SLOTS,
	accountHandle,
	backdropUrl,
	defaultWatchedListName,
	handleLabel,
	isFavoritesList,
	isSupportedCreativeWorkType,
	isWatchedList,
	isWatchlist,
	loadWatchReview,
	logoUrl,
	mediaCanonicalPath,
	mediaIdentityOf,
	mediaKey,
	mergeItemOrder,
	normalizeRating,
	parseMediaRouteKind,
	parseReviewLink,
	parseReviewUri,
	parseTmdbId,
	parseWatchLink,
	pickFavoritesList,
	planFavorites,
	posterBlobUrl,
	posterUrl,
	profileUrl,
	ratingLabel,
	ratingStars,
	recordPoster,
	reviewFromRecord,
	slugify,
	starText,
	stillUrl,
	toMediaRouteKind,
	watchLinks,
	yearOf
} from '../lib/watch-data.js';
import { reviewLinkEmbed } from '../lib/watch/link-embed.js';

const did = 'did:plc:abcdefghijklmnopqrstuvwx';
const cid = 'bafkreig6wvn2shke5segarbtcfad6qnubnlmco7cuchmg2a63qbakct6f4';

describe('titles', () => {
	it('keys, paths and route kinds', () => {
		expect(mediaKey({ creativeWorkType: 'tv_show', tmdbId: 1399 })).toBe('tv_show:1399');
		expect(
			mediaCanonicalPath({ creativeWorkType: 'movie', tmdbId: 603, title: 'The Matrix' })
		).toBe('/movie/603-the-matrix');
		expect(mediaCanonicalPath({ creativeWorkType: 'tv_show', tmdbId: 1, title: '!!!' })).toBe(
			'/tv/1-item'
		);
		expect(parseMediaRouteKind('movie')).toBe('movie');
		expect(parseMediaRouteKind('tv')).toBe('tv_show');
		expect(parseMediaRouteKind('tv_show')).toBeUndefined();
		expect(toMediaRouteKind('tv_show')).toBe('tv');
		expect(toMediaRouteKind('movie')).toBe('movie');
	});

	it('parses TMDB ids from a path segment', () => {
		expect(parseTmdbId('603-the-matrix')).toBe(603);
		expect(parseTmdbId('0603')).toBe(603);
		expect(parseTmdbId('0')).toBeNull();
		expect(parseTmdbId('abc-603')).toBeNull();
		expect(parseTmdbId('99999999999999999999')).toBeNull();
	});

	it('slugs and years', () => {
		expect(slugify('  Amélie: Le Fabuleux  Destin! ')).toBe('amlie-le-fabuleux-destin');
		expect(slugify('a'.repeat(120))).toHaveLength(100);
		expect(yearOf('2024-05-01')).toBe('2024');
		expect(yearOf('2024')).toBe('2024');
		expect(yearOf('May 2024')).toBeNull();
		expect(yearOf(null)).toBeNull();
	});

	it('tells films and shows from Popfeed’s other kinds of work', () => {
		expect(isSupportedCreativeWorkType('movie')).toBe(true);
		expect(isSupportedCreativeWorkType('tv_show')).toBe(true);
		for (const type of ['book', 'album', 'video_game', 'tv_episode', undefined])
			expect(isSupportedCreativeWorkType(type)).toBe(false);
		expect(mediaIdentityOf({ creativeWorkType: 'movie', identifiers: { tmdbId: '603' } })).toEqual({
			creativeWorkType: 'movie',
			tmdbId: 603
		});
		expect(
			mediaIdentityOf({ creativeWorkType: 'book', identifiers: { isbn13: '1' } as never })
		).toBeUndefined();
		for (const tmdbId of ['', '0', '-1', '1.5', 'abc', undefined])
			expect(mediaIdentityOf({ creativeWorkType: 'movie', identifiers: { tmdbId } })).toBe(
				undefined
			);
		expect(mediaIdentityOf({ creativeWorkType: 'album', identifiers: { tmdbId: '1' } })).toBe(
			undefined
		);
	});

	it('names accounts', () => {
		expect(accountHandle('alice.test', did)).toBe('alice.test');
		expect(accountHandle('@alice.test', did)).toBe('alice.test');
		expect(accountHandle('handle.invalid', did)).toBe(did);
		expect(accountHandle(undefined, did)).toBe(did);
		expect(accountHandle('', did)).toBe(did);
		expect(handleLabel('alice.test')).toBe('@alice.test');
		expect(handleLabel(did)).toBe('did:plc:abcdefgh…');
		expect(handleLabel('did:web:example.com')).toBe('did:web:example.com');
	});
});

describe('ratings', () => {
	it('shows 1–10 as half stars and 0 as none', () => {
		expect(ratingStars(7)).toBe(3.5);
		expect(ratingStars(12)).toBe(5);
		expect(ratingStars(-1)).toBe(0);
		expect(ratingLabel(8)).toBe('8 out of 10, 4 out of 5 stars');
		expect(starText(7)).toBe('★★★½');
		expect(starText(1)).toBe('½');
		expect(starText(10)).toBe('★★★★★');
		expect(starText(0)).toBe('');
	});

	it('reads a record’s rating', () => {
		expect(normalizeRating(8)).toBe(8);
		expect(normalizeRating(11)).toBe(10);
		expect(normalizeRating(-2)).toBe(0);
		expect(normalizeRating(6.6)).toBe(7);
		expect(normalizeRating('8')).toBe(0);
		expect(normalizeRating(Number.NaN)).toBe(0);
	});
});

describe('list kinds', () => {
	it('recognises watched lists and watchlists from any app', () => {
		expect(defaultWatchedListName('movie')).toBe('Watched Movies');
		expect(defaultWatchedListName('tv_show')).toBe('Watched Shows');
		expect(isWatchedList({ name: 'Anything', listType: 'watched' }, 'movie')).toBe(true);
		expect(isWatchedList({ name: 'Watched Shows' }, 'tv_show')).toBe(true);
		expect(isWatchedList({ name: 'Watched Shows' }, 'movie')).toBe(false);
		expect(isWatchlist({ name: 'Later', listType: 'movie_watchlist' })).toBe(true);
		expect(isWatchlist({ name: 'My Watchlist' })).toBe(true);
		expect(isWatchlist({ name: 'My Watchlist', listType: 'favorites' })).toBe(false);
	});
});

// Ported from atmo.watch's favorites tests.
describe('favourites', () => {
	const movie = (tmdbId: number) => ({ creativeWorkType: 'movie' as const, tmdbId });
	const item = (tmdbId: number) => ({ ...movie(tmdbId), uri: `at://did:plc:a/item/${tmdbId}` });

	it('recognises favourites lists', () => {
		expect(FAVORITE_SLOTS).toBe(4);
		expect(isFavoritesList({ name: 'Anything', listType: 'favorites' })).toBe(true);
		expect(isFavoritesList({ name: 'Favorites' })).toBe(false);
		expect(isFavoritesList({ name: 'Favorites', listType: 'watchlist' })).toBe(false);
	});

	it('creates a new list order from nothing', () => {
		expect(planFavorites([], [movie(1), movie(2)])).toEqual({
			create: [movie(1), movie(2)],
			remove: [],
			order: [null, null]
		});
	});

	it('reorders and replaces a slot, keeping items past the first four', () => {
		const current = [item(1), item(2), item(3), item(4), item(5)];
		expect(planFavorites(current, [movie(2), movie(1), movie(9), movie(4)])).toEqual({
			create: [movie(9)],
			remove: [item(3).uri],
			order: [item(2).uri, item(1).uri, null, item(4).uri, item(5).uri]
		});
	});

	it('promotes a later item without duplicating it and drops duplicates', () => {
		const current = [item(1), item(2), { ...item(1), uri: 'at://dup' }, item(3), item(5)];
		expect(planFavorites(current, [movie(5), movie(5)])).toEqual({
			create: [],
			remove: ['at://dup', item(1).uri, item(2).uri, item(3).uri],
			order: [item(5).uri]
		});
	});

	it('picks the newest favorites list', () => {
		const list = (rkey: string, listType?: string) => ({
			uri: `at://did:plc:a/social.popfeed.feed.list/${rkey}`,
			value: { listType }
		});
		const lists = [
			list('3aaa', 'favorites'),
			list('3zzz'),
			list('3ccc', 'favorites'),
			list('3bbb', 'favorites')
		];
		expect(pickFavoritesList(lists)).toBe(lists[2]);
		expect(pickFavoritesList([list('3aaa', 'watchlist')])).toBeUndefined();
	});

	it('keeps unmanaged items in the item order', () => {
		expect(
			mergeItemOrder(
				['f2', 'f1', 'new'],
				['f1', 'f2', 'gone'],
				['f1', 'book', 'f2', 'gone', 'game', 'book']
			)
		).toEqual(['f2', 'f1', 'new', 'book', 'game']);
		expect(mergeItemOrder(['f1'], ['f1'], undefined)).toEqual(['f1']);
	});
});

describe('images', () => {
	it('sizes TMDB paths and passes other pictures through', () => {
		const tmdb = { source: 'tmdb', path: '/abc.jpg' } as const;
		expect(posterUrl(tmdb)).toBe('https://image.tmdb.org/t/p/w500/abc.jpg');
		expect(posterUrl(tmdb, 'w342')).toBe('https://image.tmdb.org/t/p/w342/abc.jpg');
		expect(backdropUrl(tmdb)).toBe('https://image.tmdb.org/t/p/w1280/abc.jpg');
		expect(stillUrl(tmdb)).toBe('https://image.tmdb.org/t/p/w300/abc.jpg');
		expect(profileUrl('/p.jpg')).toBe('https://image.tmdb.org/t/p/h632/p.jpg');
		expect(logoUrl('/l.png', 'w185')).toBe('https://image.tmdb.org/t/p/w185/l.png');
		expect(posterUrl({ source: 'remote', url: 'https://example.com/p.jpg' })).toBe(
			'https://example.com/p.jpg'
		);
		expect(posterUrl(null)).toBeUndefined();
		expect(profileUrl(null)).toBeUndefined();
	});

	it('reads a record’s poster blob from the CDN, else its posterUrl', () => {
		const blob = { $type: 'blob', ref: { $link: cid }, mimeType: 'image/jpeg', size: 1 };
		const cdn = `https://cdn.bsky.app/img/feed_thumbnail/plain/${did}/${cid}@webp`;
		expect(posterBlobUrl(did, blob)).toBe(cdn);
		expect(posterBlobUrl(did, { cid })).toBe(cdn);
		expect(posterBlobUrl(did, JSON.stringify(blob))).toBe(cdn);
		expect(posterBlobUrl(did, { ref: {} })).toBeUndefined();
		expect(recordPoster(did, { poster: blob, posterUrl: 'https://example.com/p.jpg' })).toEqual({
			source: 'remote',
			url: cdn
		});
		expect(recordPoster(did, { posterUrl: 'https://image.tmdb.org/t/p/w500/a.jpg' })).toEqual({
			source: 'remote',
			url: 'https://image.tmdb.org/t/p/w500/a.jpg'
		});
		expect(recordPoster(did, { posterUrl: 'javascript:alert(1)' })).toBeNull();
		expect(recordPoster(did, {})).toBeNull();
	});
});

describe('links', () => {
	it('reads atmo.watch reviews, titles and lists', () => {
		expect(parseWatchLink(`https://atmo.watch/profile/${did}/review/3lreview`)).toEqual({
			kind: 'review',
			actor: did,
			rkey: '3lreview'
		});
		expect(parseWatchLink('https://atmo.watch/profile/Alice.Test/list/3llist/')).toEqual({
			kind: 'list',
			actor: 'alice.test',
			rkey: '3llist'
		});
		expect(
			parseWatchLink(`https://atmo.watch/profile/${encodeURIComponent(did)}/review/3l`)
		).toEqual({ kind: 'review', actor: did, rkey: '3l' });
		expect(parseWatchLink('https://atmo.watch/movie/603-the-matrix?ref=x')).toEqual({
			kind: 'media',
			creativeWorkType: 'movie',
			tmdbId: 603
		});
		expect(parseWatchLink('https://atmo.watch/tv/1399')).toEqual({
			kind: 'media',
			creativeWorkType: 'tv_show',
			tmdbId: 1399
		});
		for (const url of [
			'https://example.com/movie/603',
			'http://atmo.watch/movie/603',
			'https://atmo.watch/movie/603/videos',
			'https://atmo.watch/book/603',
			'https://atmo.watch/movie/abc',
			'https://atmo.watch/profile/alice.test',
			'https://atmo.watch/profile/not a handle/review/3l',
			'https://atmo.watch/profile/alice.test/review/..',
			'not a url'
		])
			expect(parseWatchLink(url)).toBeNull();
		expect(
			parseWatchLink('https://staging.example.com/tv/1', ['https://staging.example.com/'])
		).toMatchObject({ kind: 'media' });
	});

	it('reads a review on atmo.watch, on Popfeed or by its at-URI', () => {
		const ref = { actor: did, rkey: '3lreview' };
		const uri = `at://${did}/social.popfeed.feed.review/3lreview`;
		expect(parseReviewUri(uri)).toEqual(ref);
		expect(parseReviewUri(`at://${did}/social.popfeed.feed.list/3l`)).toBeNull();
		expect(parseReviewLink(uri)).toEqual(ref);
		expect(parseReviewLink(`https://atmo.watch/profile/${did}/review/3lreview`)).toEqual(ref);
		expect(parseReviewLink(`https://popfeed.social/review/${uri}`)).toEqual(ref);
		expect(parseReviewLink(`https://film.popfeed.social/review/${uri}`)).toEqual(ref);
		expect(parseReviewLink(`https://popfeed.social/review/${encodeURIComponent(uri)}`)).toEqual(
			ref
		);
		expect(
			parseReviewLink(
				`https://popfeed.social/review/at:/${did}/social.popfeed.feed.review/3lreview`
			)
		).toEqual(ref);
		expect(parseReviewLink('https://atmo.watch/movie/603')).toBeNull();
		expect(parseReviewLink(`https://popfeed.social/list/${uri}`)).toBeNull();
		expect(parseReviewLink(`https://evil.example/review/${uri}`)).toBeNull();
	});

	it('builds links to atmo.watch, or paths inside it', () => {
		const author = { did, handle: 'alice.test' };
		const media = { creativeWorkType: 'movie', tmdbId: 603, title: 'The Matrix' } as const;
		const remote = watchLinks();
		expect(remote.media(media)).toBe('https://atmo.watch/movie/603-the-matrix');
		expect(remote.profile(author)).toBe(`https://atmo.watch/profile/${did}`);
		expect(remote.review({ uri: `at://${did}/social.popfeed.feed.review/3l`, author })).toBe(
			`https://atmo.watch/profile/${did}/review/3l`
		);
		expect(remote.review({ uri: `at://${did}/app.bsky.feed.post/3l`, author })).toBeUndefined();
		expect(remote.list({ rkey: '3l', author })).toBe(`https://atmo.watch/profile/${did}/list/3l`);
		expect(watchLinks('').media(media)).toBe('/movie/603-the-matrix');
		expect(watchLinks('https://staging.example.com/').profile(author)).toBe(
			`https://staging.example.com/profile/${did}`
		);
	});
});

describe('reviewFromRecord', () => {
	const value = {
		$type: 'social.popfeed.feed.review',
		creativeWorkType: 'movie',
		identifiers: { tmdbId: '603' },
		rating: 9,
		createdAt: '2026-12-01T00:00:00.000Z',
		title: 'The Matrix',
		text: 'Still holds up.',
		containsSpoilers: true,
		isRevisit: true,
		posterUrl: 'https://image.tmdb.org/t/p/w500/m.jpg',
		releaseDate: '1999-03-31T00:00:00.000Z'
	};
	const uri = `at://${did}/social.popfeed.feed.review/3l`;

	it('makes a review card of a film or show', () => {
		expect(
			reviewFromRecord({ uri, did, value, likesCount: 3, commentsCount: 1 }, { handle: 'a.test' })
		).toEqual({
			uri,
			createdAt: value.createdAt,
			author: { did, handle: 'a.test' },
			media: {
				creativeWorkType: 'movie',
				tmdbId: 603,
				title: 'The Matrix',
				poster: { source: 'remote', url: value.posterUrl },
				year: '1999'
			},
			rating: 9,
			isRevisit: true,
			text: 'Still holds up.',
			containsSpoilers: true,
			likeCount: 3,
			commentCount: 1
		});
	});

	it('keeps records that name no title, and leaves other kinds of work out', () => {
		const bare = reviewFromRecord({
			uri,
			did,
			value: { creativeWorkType: 'tv_show', identifiers: { tmdbId: '1399' }, rating: 0 }
		});
		expect(bare).toMatchObject({
			author: { did, handle: did },
			media: { title: '', poster: null, year: null, creativeWorkType: 'tv_show' },
			rating: 0,
			text: '',
			containsSpoilers: false
		});
		expect(
			reviewFromRecord({
				uri,
				did,
				value: { ...value, creativeWorkType: 'book', identifiers: { isbn13: '978' } as never }
			})
		).toBeUndefined();
	});
});

describe('loadWatchReview', () => {
	const pds = 'https://pds.example.com';
	const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
	const record = {
		$type: 'social.popfeed.feed.review',
		creativeWorkType: 'movie',
		identifiers: { tmdbId: '603' },
		rating: 8,
		createdAt: '2026-12-01T00:00:00.000Z',
		title: 'The Matrix',
		text: 'Still holds up.',
		poster: { $type: 'blob', ref: { $link: cid }, mimeType: 'image/jpeg', size: 1 }
	};
	const answers = (
		override: (url: string) => Response | undefined = () => undefined,
		value: unknown = record
	) =>
		vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
			const url = String(input);
			if (init?.redirect !== 'manual') throw new TypeError('Redirects must not be followed');
			const custom = override(url);
			if (custom) return custom;
			if (url.includes('com.atproto.identity.resolveHandle?handle=alice.test'))
				return json({ did });
			if (url === `https://plc.directory/${did}`)
				return json({
					id: did,
					service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: pds }]
				});
			if (url.includes('app.bsky.actor.getProfile'))
				return json({
					did,
					handle: 'alice.test',
					displayName: 'Alice',
					avatar: 'https://cdn.example.com/a.jpg'
				});
			if (
				url ===
				`${pds}/xrpc/com.atproto.repo.getRecord?repo=${encodeURIComponent(did)}&collection=social.popfeed.feed.review&rkey=3l`
			)
				return json({ uri: `at://${did}/social.popfeed.feed.review/3l`, value });
			return json({ error: 'NotFound' }, 404);
		});

	it('reads the record from the author’s PDS, by DID or handle', async () => {
		const fetch = answers();
		const review = await loadWatchReview({ actor: 'alice.test', rkey: '3l' }, { fetch });
		expect(review).toMatchObject({
			uri: `at://${did}/social.popfeed.feed.review/3l`,
			author: {
				did,
				handle: 'alice.test',
				displayName: 'Alice',
				avatarUrl: 'https://cdn.example.com/a.jpg'
			},
			media: {
				title: 'The Matrix',
				poster: {
					source: 'remote',
					url: `https://cdn.bsky.app/img/feed_thumbnail/plain/${did}/${cid}@webp`
				}
			},
			rating: 8,
			likeCount: 0
		});
		expect(fetch).toHaveBeenCalledTimes(4);
		expect(await loadWatchReview({ actor: did, rkey: '3l' }, { fetch: answers() })).toMatchObject({
			author: { handle: 'alice.test' }
		});
	});

	it('shows nothing for missing reviews, other works, no title and labeled authors', async () => {
		expect(await loadWatchReview({ actor: did, rkey: 'gone' }, { fetch: answers() })).toBeNull();
		for (const value of [
			{ ...record, creativeWorkType: 'album' },
			{ ...record, title: '  ' },
			{ ...record, $type: 'social.popfeed.feed.list' }
		])
			expect(
				await loadWatchReview({ actor: did, rkey: '3l' }, { fetch: answers(undefined, value) })
			).toBeNull();
		const labeled = answers((url) =>
			url.includes('getProfile')
				? json({ did, handle: 'alice.test', labels: [{ src: 'did:plc:mod', val: '!hide' }] })
				: undefined
		);
		expect(await loadWatchReview({ actor: did, rkey: '3l' }, { fetch: labeled })).toBeNull();
		const unknown = answers((url) => (url.includes('resolveHandle') ? json({}, 400) : undefined));
		expect(await loadWatchReview({ actor: 'nobody.test', rkey: '3l' }, { fetch: unknown })).toBe(
			null
		);
	});

	it('still shows the review when the AppView does not answer, and throws when the PDS fails', async () => {
		const noProfile = answers((url) => (url.includes('getProfile') ? json({}, 502) : undefined));
		expect(await loadWatchReview({ actor: did, rkey: '3l' }, { fetch: noProfile })).toMatchObject({
			author: { did, handle: did }
		});
		const down = answers((url) => (url.startsWith(pds) ? json({}, 503) : undefined));
		await expect(loadWatchReview({ actor: did, rkey: '3l' }, { fetch: down })).rejects.toThrow(
			'Could not load the review.'
		);
		const local = answers((url) =>
			url.startsWith('https://plc.directory')
				? json({
						id: did,
						service: [
							{
								id: '#atproto_pds',
								type: 'AtprotoPersonalDataServer',
								serviceEndpoint: 'http://localhost:2583'
							}
						]
					})
				: undefined
		);
		expect(await loadWatchReview({ actor: did, rkey: '3l' }, { fetch: local })).toBeNull();
	});
});

describe('reviewLinkEmbed', () => {
	const embeds = [reviewLinkEmbed()];
	const uri = `at://${did}/social.popfeed.feed.review/3lreview`;

	it('matches review links on atmo.watch and Popfeed, and a review’s at-URI on its own', () => {
		for (const value of [
			`https://atmo.watch/profile/${did}/review/3lreview`,
			`https://popfeed.social/review/${uri}`,
			uri
		]) {
			const match = resolveLinkEmbed(value, embeds);
			expect(match?.embed.id).toBe('watch-review');
			expect(match?.ref).toMatchObject({
				actor: did,
				rkey: '3lreview',
				href: `https://atmo.watch/profile/${did}/review/3lreview`
			});
		}
		expect(
			resolveLinkEmbed('https://atmo.watch/profile/Alice.Test/review/3l', embeds)?.ref
		).toMatchObject({ href: 'https://atmo.watch/profile/alice.test/review/3l' });
	});

	it('leaves titles, lists, other collections and other sites alone', () => {
		for (const value of [
			'https://atmo.watch/movie/603-the-matrix',
			`https://atmo.watch/profile/${did}/list/3l`,
			`at://${did}/social.popfeed.feed.list/3l`,
			`at://${did}/app.bsky.feed.post/3l`,
			`https://example.com/profile/${did}/review/3l`
		])
			expect(resolveLinkEmbed(value, embeds)).toBeNull();
	});

	it('leads where the app says and reads with the app’s loader', async () => {
		const load = vi.fn(async () => null);
		const [embed] = [reviewLinkEmbed({ href: ({ rkey }) => `/r/${rkey}`, load })];
		const match = resolveLinkEmbed(uri, [embed]);
		expect(match?.ref).toMatchObject({ href: '/r/3lreview' });
		await embed.data!(match!.ref as never, {});
		expect(load).toHaveBeenCalledWith(expect.objectContaining({ rkey: '3lreview' }), {});
	});
});
