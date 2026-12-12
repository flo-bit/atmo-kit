import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
	blueskyProfilePreview,
	rewritePreviewHead,
	decodeStatusId,
	encodeStatusId
} from '@atmo-dev/kit/og';

test('built OG helpers work without a framework or browser', () => {
	const site = { origin: 'https://app.example', siteName: 'App' };
	const did = 'did:web:person.example';
	const profile = blueskyProfilePreview({ did, handle: 'person.example' }, site);
	assert.match(
		rewritePreviewHead('<head></head>', profile, site),
		/<title>@person.example<\/title>/
	);
	const post = { did, rkey: '123' };
	assert.deepEqual(decodeStatusId(encodeStatusId(post)), post);
});

test('the entire OG graph uses only local OG modules and platform primitives', () => {
	const visited = new Set();
	function check(url) {
		if (visited.has(url.href)) return;
		visited.add(url.href);
		const code = readFileSync(url, 'utf8');
		assert.doesNotMatch(
			code,
			/\b(?:fetch|require|import)\s*\(|\b(?:window|document|WebAssembly)\./
		);
		for (const [, path] of code.matchAll(/\b(?:from|import)\s*['"]([^'"]+)['"]/g)) {
			const child = new URL(path, url);
			assert.ok(child.href.startsWith(new URL('../dist/og/', import.meta.url).href));
			check(child);
		}
	}
	check(new URL('../dist/og.js', import.meta.url));
});
