import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

// The actual public, built entry point in plain Node: no Vite, Svelte loader or DOM.
import {
	configureAtproto,
	getRepo,
	parseTangledLink,
	starRecord,
	tangledUrl
} from '@atmo-dev/kit/tangled-data';

test('Tangled data helpers work on the server through the published export', async () => {
	assert.equal(typeof configureAtproto, 'function');
	assert.deepEqual(parseTangledLink('https://tangled.sh/@Tangled.org/core/pulls/17/latest'), {
		kind: 'pull',
		owner: 'tangled.org',
		repo: 'core',
		number: 17,
		url: 'https://tangled.sh/@Tangled.org/core/pulls/17/latest'
	});
	assert.equal(parseTangledLink('https://example.com/tangled.org/core'), null);
	assert.equal(
		tangledUrl({ kind: 'issue', owner: 'tangled.org', repo: 'core', number: 3 }),
		'https://tangled.org/tangled.org/core/issues/3'
	);
	assert.equal(
		starRecord('did:plc:j5hmlfdrwkvtxm7cjmu7j2is').subject.$type,
		'org.tangled.feed.star#repo'
	);
	// Reads take the caller's fetch.
	const seen = [];
	const fetch = async (url) => {
		seen.push(String(url));
		return new Response(JSON.stringify({ error: 'RecordNotFound' }), { status: 404 });
	};
	assert.equal(await getRepo('did:plc:wshs7t2adsemcrrd4snkeqli', 'nope', { fetch }), null);
	assert.deepEqual(seen, ['https://api.tangled.org/xrpc/org.tangled.query.enrichResponse']);
	// Reads end after their time limit.
	const hanging = (url, init) =>
		new Promise((_, reject) =>
			init.signal.addEventListener('abort', () => reject(init.signal.reason))
		);
	await assert.rejects(
		getRepo('did:plc:wshs7t2adsemcrrd4snkeqli', 'core', { fetch: hanging, timeout: 20 }),
		{
			name: 'TimeoutError'
		}
	);
});

test('the Tangled data entry imports only its own modules and a fixed list of packages', () => {
	// Anything else (Svelte, components, styles, icons) does not belong on the server.
	const packages = new Set(['@atcute/lexicons/syntax']);
	const visited = new Set();
	function visit(url) {
		if (visited.has(url.href)) return;
		visited.add(url.href);
		const source = readFileSync(url, 'utf8');
		for (const match of source.matchAll(/(?:from\s*|import\s*\(?\s*)['"]([^'"]+)['"]/g)) {
			const specifier = match[1];
			if (specifier.startsWith('.')) {
				assert.match(specifier, /\.js$/, `${url.pathname} imports ${specifier}`);
				visit(new URL(specifier, url));
			} else assert.ok(packages.has(specifier), `${url.pathname} imports ${specifier}`);
		}
	}
	visit(new URL('../dist/tangled-data.js', import.meta.url));
	assert.ok(visited.size > 3);
});

test('the Tangled UI entry is the same module under every condition and re-exports the data', () => {
	const { exports } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
	const targets = Object.entries(exports['./tangled']).filter(([key]) => key !== 'types');
	assert.ok(targets.length);
	for (const [, target] of targets) assert.equal(target, './dist/tangled.js');
	const ui = new URL('../dist/tangled.js', import.meta.url);
	assert.ok(existsSync(ui));
	assert.match(readFileSync(ui, 'utf8'), /['"]\.\/tangled-data\.js['"]/);
});
