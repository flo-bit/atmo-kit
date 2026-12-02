import { describe, expect, it } from 'vitest';
import {
	TILE_MIN_HEIGHT,
	TileRuns,
	needsFullscreen,
	parseTilePointer,
	tileLimits,
	tilePresentation,
	tileProblem,
	tileStartSize,
	tileSupport
} from '../lib/tiles-data.js';

const did = 'did:plc:izttpdp3l6vss5crelt5kcux';
const cid = 'bafyreiethszxf7fkrwuozaw24qdek3t27qr7l4up2q43n3lehyqkypk4za';

describe('parseTilePointer', () => {
	it('reads a strongRef and a plain at-URI', () => {
		expect(parseTilePointer({ uri: `at://${did}/ing.dasl.masl/muni-apps-announce`, cid })).toEqual({
			uri: `at://${did}/ing.dasl.masl/muni-apps-announce`,
			did,
			rkey: 'muni-apps-announce',
			cid
		});
		expect(parseTilePointer(`at://did:web:tiles.example.com/ing.dasl.masl/3mx6h2wjtgq2h`)).toEqual({
			uri: 'at://did:web:tiles.example.com/ing.dasl.masl/3mx6h2wjtgq2h',
			did: 'did:web:tiles.example.com',
			rkey: '3mx6h2wjtgq2h'
		});
	});

	it('refuses a handle, so that nothing is ever resolved to a DID twice', () => {
		for (const repo of ['evil.example', 'robin.berjon.com', 'did.example', '@alice.test'])
			expect(parseTilePointer({ uri: `at://${repo}/ing.dasl.masl/x`, cid })).toBeNull();
	});

	it('refuses DIDs the loader would not fetch, and anything that only looks like one', () => {
		for (const repo of [
			'did:plc:short',
			'did:plc:IZTTPDP3L6VSS5CRELT5KCUX',
			`${did}x`,
			'did:web:localhost',
			'did:web:example.com:8080',
			'did:web:example.com%3A8080',
			'did:web:example.com:path',
			'did:key:z6MkhaXgBZDvotDkL5257faiztiGiC2QtKLGpbnnEGta2doK',
			'did:web:',
			`user@${did}`
		])
			expect(parseTilePointer(`at://${repo}/ing.dasl.masl/x`)).toBeNull();
	});

	it('refuses other collections, extra parts, queries and bad record keys', () => {
		for (const uri of [
			`at://${did}/app.bsky.feed.post/x`,
			`at://${did}/ing.dasl.masl`,
			`at://${did}/ing.dasl.masl/x/y`,
			`at://${did}/ing.dasl.masl/x?cid=${cid}`,
			`at://${did}/ing.dasl.masl/x#frag`,
			`at://${did}/ing.dasl.masl/..`,
			`at://${did}/ing.dasl.masl/a b`,
			`https://${did}/ing.dasl.masl/x`,
			` at://${did}/ing.dasl.masl/x`
		])
			expect(parseTilePointer(uri)).toBeNull();
		for (const value of [null, undefined, 3, {}, { uri: 3 }, [], { cid }])
			expect(parseTilePointer(value)).toBeNull();
	});

	it('keeps the pointer and drops a CID that is not one', () => {
		for (const bad of ['', 'not-a-cid', 3, null, `${cid}?x`, 'Qmabc'])
			expect(parseTilePointer({ uri: `at://${did}/ing.dasl.masl/x`, cid: bad })).toEqual({
				uri: `at://${did}/ing.dasl.masl/x`,
				did,
				rkey: 'x'
			});
	});
});

describe('sizing', () => {
	const inline = tileLimits({ width: 566, viewportHeight: 900, chrome: 118 });

	it('fixes the width to the column and caps the height to the window less the app bars', () => {
		expect(inline).toEqual({ minWidth: 566, maxWidth: 566, minHeight: 160, maxHeight: 782 });
	});

	it('gives a tile over the page exactly the space under the bar', () => {
		expect(tileLimits({ width: 1280, viewportHeight: 855, fullscreen: true })).toEqual({
			minWidth: 1280,
			maxWidth: 1280,
			minHeight: 855,
			maxHeight: 855
		});
	});

	it('never caps below the least height, however small the window', () => {
		const tiny = tileLimits({ width: 300, viewportHeight: 300, chrome: 250 });
		expect(tiny.maxHeight).toBe(TILE_MIN_HEIGHT);
		expect(tiny.minHeight).toBe(TILE_MIN_HEIGHT);
		expect(tileLimits({ width: 0, viewportHeight: 0 })).toEqual({
			minHeight: TILE_MIN_HEIGHT,
			maxHeight: TILE_MIN_HEIGHT
		});
	});

	it('starts at the height the manifest is designed for, at the column width', () => {
		const sizing = { width: 400, height: 640, minWidth: 280, minHeight: 420 };
		expect(tileStartSize(sizing, 566, inline)).toEqual({ width: 566, height: 640 });
	});

	it('uses a 16:9 shape for a tile that asks for nothing', () => {
		expect(tileStartSize(undefined, 566, inline)).toEqual({ width: 566, height: 318 });
	});

	it('keeps a tile inside the host limits whatever its manifest says', () => {
		expect(tileStartSize({ height: 5000, minHeight: 4000 }, 566, inline).height).toBe(782);
		expect(tileStartSize({ height: 1, maxHeight: 2 }, 566, inline).height).toBe(160);
		expect(tileStartSize({ width: 5000, minWidth: 4000 }, 566, inline).width).toBe(566);
	});

	it('opens a tile over the page only when its declared minimum does not fit', () => {
		expect(needsFullscreen({ minWidth: 280, minHeight: 420 }, inline)).toBe(false);
		expect(needsFullscreen({ minWidth: 800 }, inline)).toBe(true);
		expect(needsFullscreen({ minHeight: 800 }, inline)).toBe(true);
		// A designed size is a wish, not a need.
		expect(needsFullscreen({ width: 960, height: 2000 }, inline)).toBe(false);
		expect(needsFullscreen(undefined, inline)).toBe(false);
	});

	it('lets the host decide first, and the tile only within what the host allows', () => {
		const big = { minWidth: 800 };
		expect(tilePresentation({ sizing: big, inline })).toBe('fullscreen');
		expect(tilePresentation({ sizing: big, inline, allowFullscreen: false })).toBe('inline');
		expect(tilePresentation({ sizing: {}, inline })).toBe('inline');
		expect(tilePresentation({ host: 'fullscreen', sizing: {}, inline })).toBe('fullscreen');
		expect(tilePresentation({ host: 'fullscreen', allowFullscreen: false, inline })).toBe(
			'fullscreen'
		);
	});
});

describe('TileRuns', () => {
	it('runs up to the cap and stops nothing before it', () => {
		const runs = new TileRuns<string>(2);
		expect(runs.start('a')).toEqual([]);
		expect(runs.start('b')).toEqual([]);
		expect(runs.size).toBe(2);
	});

	it('makes room with the tile that has been out of view longest', () => {
		const runs = new TileRuns<string>(3);
		runs.start('a', 0);
		runs.start('b', 1);
		runs.start('c', 2);
		runs.seen('c', false, 10);
		runs.seen('a', false, 20);
		expect(runs.start('d', 30)).toEqual(['c']);
		expect(runs.start('e', 40)).toEqual(['a']);
		expect(runs.has('b')).toBe(true);
	});

	it('stops the first started when every tile is in view', () => {
		const runs = new TileRuns<string>(2);
		runs.start('a');
		runs.start('b');
		expect(runs.start('c')).toEqual(['a']);
		expect(runs.start('d')).toEqual(['b']);
		expect(runs.size).toBe(2);
	});

	it('counts a tile that came back into view as in view', () => {
		const runs = new TileRuns<string>(2);
		runs.start('a', 0);
		runs.start('b', 1);
		runs.seen('b', false, 5);
		runs.seen('b', true, 6);
		expect(runs.start('c', 7)).toEqual(['a']);
	});

	it('frees room when a tile ends, and restarting one takes no second place', () => {
		const runs = new TileRuns<string>(2);
		runs.start('a');
		runs.start('b');
		runs.end('a');
		expect(runs.start('c')).toEqual([]);
		expect(runs.start('c')).toEqual([]);
		expect(runs.size).toBe(2);
	});

	it('always runs at least one', () => {
		const runs = new TileRuns<string>(0);
		expect(runs.max).toBe(1);
		runs.start('a');
		expect(runs.start('b')).toEqual(['a']);
	});
});

describe('tileSupport', () => {
	const serviceWorker = {};
	const chrome =
		'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36';

	it('takes Chromium for contained, by its client hints or its user agent', () => {
		expect(
			tileSupport({ serviceWorker, userAgentData: { brands: [{ brand: 'Chromium' }] } })
		).toEqual({ supported: true, contained: true });
		expect(tileSupport({ serviceWorker, userAgent: chrome }).contained).toBe(true);
		expect(tileSupport({ serviceWorker, userAgent: `${chrome} Edg/157.0.0.0` }).contained).toBe(
			true
		);
	});

	it('takes Firefox, Safari and every browser on iOS for not contained', () => {
		for (const userAgent of [
			'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:160.0) Gecko/20100101 Firefox/160.0',
			'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.4 Safari/605.1.15',
			'Mozilla/5.0 (iPhone; CPU iPhone OS 26_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/157.0.0.0 Mobile/15E148 Safari/604.1',
			'Mozilla/5.0 (iPhone; CPU iPhone OS 26_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/160.0 Mobile/15E148 Safari/605.1.15',
			''
		])
			expect(tileSupport({ serviceWorker, userAgent })).toEqual({
				supported: true,
				contained: false
			});
	});

	it('says when the runtime cannot start at all', () => {
		expect(tileSupport({ userAgent: chrome }).supported).toBe(false);
		expect(tileSupport(undefined).supported).toBe(false);
	});
});

describe('tileProblem', () => {
	it('has plain words for what the loader reports, and never the loader message', () => {
		expect(tileProblem('worker')).toMatch(/third-party storage/);
		expect(tileProblem('unsupported')).toMatch(/too old/);
		expect(tileProblem('timeout', 'dock')).toMatch(/service is not answering/);
		expect(tileProblem('timeout', 'content')).toMatch(/too long/);
		expect(tileProblem('not-found')).toMatch(/no longer exists/);
		expect(tileProblem('focus')).toMatch(/keyboard/);
		expect(tileProblem(undefined)).toBe('This mini-app could not be started.');
		expect(tileProblem('<img src=x onerror=alert(1)>')).toBe('This mini-app could not be started.');
	});
});
