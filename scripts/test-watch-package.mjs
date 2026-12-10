import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// The actual public, built entry point in plain Node: no Vite, Svelte loader or DOM.
import {
	REVIEW_COLLECTION,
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

test('the watch data entry never pulls in Svelte, components or styles', () => {
	const visited = new Set();
	function visit(url) {
		if (visited.has(url.href)) return;
		visited.add(url.href);
		const source = readFileSync(url, 'utf8');
		for (const match of source.matchAll(/(?:from\s*|import\s*\(?\s*)['"]([^'"]+)['"]/g)) {
			const specifier = match[1];
			assert.doesNotMatch(
				specifier,
				/\.svelte(?:\.js)?$|\.css$|^(?:svelte|hls\.js|maplibre-gl|svelte-maplibre-gl)(?:\/|$)/,
				`${url.pathname} imports ${specifier}`
			);
			if (specifier.startsWith('.') && specifier.endsWith('.js')) visit(new URL(specifier, url));
		}
	}
	visit(new URL('../dist/watch-data.js', import.meta.url));
	assert.ok(visited.size > 5);
});

test('the main Kit entry does not carry the watch components', () => {
	const main = readFileSync(new URL('../dist/index.js', import.meta.url), 'utf8');
	assert.doesNotMatch(main, /['"]\.\/watch/);
});
