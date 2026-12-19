import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// The actual public, built entry point in plain Node: no Vite, Svelte loader or DOM.
import { TileRuns, parseTilePointer, tileLimits, tileSupport } from '@atmo-dev/kit/tiles-data';

test('tile helpers work on the server through the published export', () => {
	const did = 'did:plc:izttpdp3l6vss5crelt5kcux';
	assert.equal(parseTilePointer(`at://${did}/ing.dasl.masl/x`)?.did, did);
	assert.equal(parseTilePointer('at://evil.example/ing.dasl.masl/x'), null);
	assert.equal(tileLimits({ width: 500, viewportHeight: 800, chrome: 100 }).maxHeight, 700);
	assert.equal(tileSupport(undefined).supported, false);
	assert.equal(new TileRuns(2).max, 2);
});

test('the tiles data entry never pulls in Svelte, components or the loader', () => {
	const visited = new Set();
	function visit(url) {
		if (visited.has(url.href)) return;
		visited.add(url.href);
		const source = readFileSync(url, 'utf8');
		for (const match of source.matchAll(/(?:from\s*|import\s*\(?\s*)['"]([^'"]+)['"]/g)) {
			const specifier = match[1];
			assert.doesNotMatch(
				specifier,
				/\.svelte(?:\.js)?$|\.css$|^(?:svelte|@dasl\/tile-loader)(?:\/|$)/,
				`${url.pathname} imports ${specifier}`
			);
			if (specifier.startsWith('.') && specifier.endsWith('.js')) visit(new URL(specifier, url));
		}
	}
	visit(new URL('../dist/tiles-data.js', import.meta.url));
	assert.ok(visited.size >= 5);
});

test('the tiles entry advertises write confirmations, context images, data requests and viewport readiness to hosts', () => {
	const entry = import.meta.resolve('@atmo-dev/kit/tiles');
	for (const url of [entry, entry.replace(/\.js$/, '.d.ts')]) {
		const source = readFileSync(new URL(url), 'utf8');
		assert.match(source, /export (?:declare )?const TILE_WRITE_CONFIRMATION_VERSION = 1;/);
		assert.match(source, /export (?:declare )?const TILE_CONTEXT_BLOB_VERSION = 1;/);
		assert.match(source, /export (?:declare )?const TILE_DATA_REQUEST_VERSION = 1;/);
		assert.match(source, /export (?:declare )?const TILE_VIEWPORT_READY_VERSION = 1;/);
	}
});

test('the loader is only imported lazily, and never from the main entry', () => {
	const host = readFileSync(new URL('../dist/tiles/host.js', import.meta.url), 'utf8');
	assert.doesNotMatch(host, /^import\s[^;]*['"]@dasl\/tile-loader/m);
	assert.match(host, /import\(['"]@dasl\/tile-loader['"]\)/);
	const main = readFileSync(new URL('../dist/index.js', import.meta.url), 'utf8');
	assert.doesNotMatch(main, /tiles/);
});

test('the tile loader and lexicon are pinned to exact versions', () => {
	// Their code runs in every host page: a new release is adopted here on purpose, not by
	// whatever an app's install resolves a range to.
	const { dependencies } = JSON.parse(
		readFileSync(new URL('../package.json', import.meta.url), 'utf8')
	);
	for (const name of ['@dasl/tile-loader', '@dasl/tile-lexicon'])
		assert.match(dependencies[name], /^\d+\.\d+\.\d+$/, `${name} is ${dependencies[name]}`);
});

test('at-URI embeds work on the server through the published exports', async () => {
	const { isBareAtUri, paragraphParts } = await import('@atmo-dev/kit/richtext');
	const { loadTileCard } = await import('@atmo-dev/kit/tiles-data');
	const uri = 'at://did:plc:izttpdp3l6vss5crelt5kcux/ing.dasl.masl/x';
	assert.equal(isBareAtUri(` ${uri} `), uri);
	assert.equal(isBareAtUri(`${uri}?q`), undefined);
	assert.equal(typeof loadTileCard, 'function');
	const line = [{ type: 'text', value: 'a' }, { type: 'break' }, { type: 'text', value: uri }];
	assert.equal(paragraphParts(line, (url) => url === uri, { atUri: true })[1].embed, uri);
	assert.equal(paragraphParts(line, () => true).length, 1);
	assert.equal(paragraphParts(line, () => false, { atUri: true }).length, 1);
});

test('loadTileCard reads a card in plain Node without following redirects', async () => {
	const { loadTileCard, parseTilePointer } = await import('@atmo-dev/kit/tiles-data');
	const did = 'did:plc:izttpdp3l6vss5crelt5kcux';
	const seen = [];
	const fetch = async (url, init) => {
		seen.push(init?.redirect);
		if (init?.redirect === 'error') throw new TypeError('Invalid redirect value');
		const answer = (value) => new Response(JSON.stringify(value));
		if (url.startsWith('https://plc.directory/'))
			return answer({
				id: did,
				service: [
					{
						id: '#atproto_pds',
						type: 'AtprotoPersonalDataServer',
						serviceEndpoint: 'https://pds.example.com'
					}
				]
			});
		return answer({ value: { $type: 'ing.dasl.masl', tile: { name: 'Protist' } } });
	};
	const card = await loadTileCard(parseTilePointer(`at://${did}/ing.dasl.masl/x`), {
		fetch,
		handle: false
	});
	assert.equal(card.title, 'Protist');
	assert.ok(seen.every((value) => value === 'manual'));
});
