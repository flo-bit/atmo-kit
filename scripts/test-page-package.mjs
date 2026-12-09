import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

// The page.atmo entries, as published: plain Node, no Vite, Svelte loader or DOM.
// Later entries (page, page-sources, page-load, page-editor/core) join PURE_ENTRIES as they land.
const PURE_ENTRIES = { 'page-theme': '../dist/page/theme/index.js' };

/** Every module an entry reaches through static and dynamic relative imports. */
function graph(entry) {
	const visited = new Map();
	function visit(url) {
		// Type-only modules named in JSDoc `import()` have no runtime file.
		if (visited.has(url.href) || !existsSync(url)) return;
		const source = readFileSync(url, 'utf8');
		visited.set(url.href, source);
		for (const [, specifier] of source.matchAll(/(?:from\s*|import\s*\(?\s*)['"]([^'"]+)['"]/g)) {
			if (specifier.startsWith('.')) visit(new URL(specifier, url));
		}
	}
	visit(new URL(entry, import.meta.url));
	return visited;
}

const specifiers = (source) =>
	[...source.matchAll(/(?:from\s*|import\s*\(?\s*)['"]([^'"]+)['"]/g)].map((match) => match[1]);

test('the pure page entries load in plain Node', async () => {
	const { resolveTheme, themeToCss, themeAttributes, nodeColorVars, fonts } =
		await import('@atmo-dev/kit/page-theme');
	const theme = resolveTheme({ preset: 'mono-1' });
	assert.equal(theme.preset, 'mono-1');
	assert.match(themeToCss(theme), /^:root \{/);
	assert.equal(typeof themeAttributes(theme), 'object');
	assert.deepEqual(nodeColorVars('not a colour'), {});
	assert.equal(fonts.geist.stylesheet, '@atmo-dev/kit/page-theme/fonts/geist.css');
});

test('the pure page entries import no Svelte, editor, Node or DOM at module top', () => {
	for (const [name, entry] of Object.entries(PURE_ENTRIES)) {
		for (const [href, source] of graph(entry)) {
			const file = `${name}: ${new URL(href).pathname}`;
			for (const specifier of specifiers(source)) {
				assert.doesNotMatch(
					specifier,
					/\.svelte(?:\.js)?$|\.css$|^(?:svelte|@tiptap|node:)(?:\/|$)/,
					`${file} imports ${specifier}`
				);
			}
			assert.doesNotMatch(source, /^(?:const|let|var|export)?[^\n]*\b(?:window|document)\./m, file);
		}
	}
});

test('every theme font has a stylesheet behind its export', () => {
	for (const id of ['geist', 'geist-mono', 'nunito', 'source-serif-4', 'all']) {
		const url = new URL(`../dist/page/theme/fonts/${id}.css`, import.meta.url);
		assert.ok(existsSync(url), `${id}.css`);
		assert.doesNotMatch(readFileSync(url, 'utf8'), /https?:/);
	}
});

test('page code stays out of the main entry and the kit theme’s Tailwind sources', () => {
	const main = graph('../dist/index.js');
	for (const href of main.keys()) assert.doesNotMatch(href, /\/dist\/page\//, href);
	const theme = readFileSync(new URL('../dist/theme.css', import.meta.url), 'utf8');
	assert.match(theme, /@source not '\.\/page';/);
	const page = readFileSync(new URL('../dist/page/page.css', import.meta.url), 'utf8');
	assert.match(page, /@source '\.\/';/);
});
