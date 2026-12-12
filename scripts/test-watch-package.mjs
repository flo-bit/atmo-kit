import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// The actual public, built entry point in plain Node: no Vite, Svelte loader or DOM.
import {
	REVIEW_COLLECTION,
	buildListItemRecord,
	buildReviewRecord,
	planRating,
	planWatchlist,
	resolveWatchlist,
	isWatchlist,
	mediaCanonicalPath,
	parseReviewLink,
	planFavorites,
	posterUrl,
	reviewFromRecord,
	starText,
	watchLinks
} from '@atmo-dev/kit/watch-data';

test('the watch entries are the same module under every condition', () => {
	const { exports } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
	for (const [entry, file] of [
		['./watch', './dist/watch.js'],
		['./watch-data', './dist/watch-data.js']
	]) {
		const targets = Object.entries(exports[entry]).filter(([key]) => key !== 'types');
		assert.ok(targets.length);
		for (const [, target] of targets) assert.equal(target, file);
	}
});

test('watch data helpers work on the server through the published export', () => {
	assert.equal(REVIEW_COLLECTION, 'social.popfeed.feed.review');
	assert.equal(
		mediaCanonicalPath({ creativeWorkType: 'tv_show', tmdbId: 1399, title: 'A Show' }),
		'/tv/1399-a-show'
	);
	assert.equal(
		posterUrl({ source: 'tmdb', path: '/p.jpg' }, 'w342'),
		'https://image.tmdb.org/t/p/w342/p.jpg'
	);
	assert.equal(starText(7), '★★★½');
	assert.equal(isWatchlist({ name: 'Later', listType: 'watchlist' }), true);
	assert.deepEqual(planFavorites([], [{ creativeWorkType: 'movie', tmdbId: 1 }]).order, [null]);
	assert.deepEqual(
		parseReviewLink('https://popfeed.social/review/at://did:plc:abc/social.popfeed.feed.review/3l'),
		{ actor: 'did:plc:abc', rkey: '3l' }
	);
	assert.equal(
		watchLinks().profile({ did: 'did:plc:abc', handle: 'a.test' }),
		'https://atmo.watch/profile/did:plc:abc'
	);
	const review = reviewFromRecord({
		uri: 'at://did:plc:abc/social.popfeed.feed.review/3l',
		did: 'did:plc:abc',
		value: { creativeWorkType: 'movie', identifiers: { tmdbId: '603' }, rating: 8, title: 'X' }
	});
	assert.equal(review?.media.tmdbId, 603);
});

test('write plans and builders are available without an app runtime', () => {
	const media = { creativeWorkType: 'movie', tmdbId: 603 };
	const metadata = { title: 'The Matrix', genres: [], backdrop: null };
	const input = { did: 'did:plc:abc', media, lists: [], items: [], now: 0 };
	const { review } = planRating({ ...input, today: '1970-01-01', reviews: [], rating: 7 });
	assert.equal(buildReviewRecord({ media, metadata, log: review }).rating, 7);
	const { record } = planWatchlist({ ...input, selected: true });
	assert.equal(record.listType, 'movie_watchlist');
	const listUri = `at://${input.did}/${record.$type}/key`;
	const item = buildListItemRecord({ media, metadata, listUri, addedAt: record.createdAt });
	assert.equal(item.identifiers.tmdbId, '603');
	assert.equal(typeof resolveWatchlist, 'function');
});

// The only packages `watch-data` may reach. Anything else (Svelte, icons, bits-ui…) needs a reason.
const PACKAGES = new Set(['@atcute/lexicons/syntax']);

test('the watch data entry never pulls in Svelte, components, styles or other packages', () => {
	const visited = new Set();
	function visit(url) {
		if (visited.has(url.href)) return;
		visited.add(url.href);
		const source = readFileSync(url, 'utf8');
		for (const match of source.matchAll(/(?:from\s*|import\s*\(?\s*)['"]([^'"]+)['"]/g)) {
			const specifier = match[1];
			if (!specifier.startsWith('.')) {
				// Review likes generate a stable key to reuse after an ambiguous create failure.
				const likeKey = url.pathname.endsWith('/watch/likes.js') && specifier === '@atcute/tid';
				assert.ok(likeKey || PACKAGES.has(specifier), `${url.pathname} imports ${specifier}`);
				continue;
			}
			assert.match(specifier, /\.js$/, `${url.pathname} imports ${specifier}`);
			assert.doesNotMatch(specifier, /\.svelte\.js$/, `${url.pathname} imports ${specifier}`);
			visit(new URL(specifier, url));
		}
	}
	visit(new URL('../dist/watch-data.js', import.meta.url));
	assert.ok(visited.size > 5);
});

test('the main Kit entry does not carry the watch components', () => {
	const main = readFileSync(new URL('../dist/index.js', import.meta.url), 'utf8');
	assert.doesNotMatch(main, /['"]\.\/watch/);
});
