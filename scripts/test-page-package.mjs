import assert from 'node:assert/strict';
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);

// The page.atmo entries, as published: plain Node, no Vite, Svelte loader or DOM.
// Later entries (page-load) join PURE_ENTRIES as they land.
const PURE_ENTRIES = {
	'page-theme': '../dist/page/theme/index.js',
	page: '../dist/page/index.js',
	'page-sources': '../dist/page/sources/index.js',
	'page-cards/match': '../dist/page/cards/pure/match.js',
	'page-editor/core': '../dist/page/editor/core/index.js'
};

/**
 * Module specifiers in built code: `… from '…'` (imports and re-exports, also across lines),
 * `import '…'` and `import('…')`.
 */
const specifiers = (source) =>
	[...source.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)].map((match) => match[1]);

/** Every module an entry reaches through static and dynamic relative imports. */
function graph(entry) {
	const visited = new Map();
	function visit(url) {
		// Type-only modules named in JSDoc `import()` have no runtime file.
		if (visited.has(url.href) || !existsSync(url)) return;
		const source = readFileSync(url, 'utf8');
		visited.set(url.href, source);
		for (const specifier of specifiers(source)) {
			if (specifier.startsWith('.')) visit(new URL(specifier, url));
		}
	}
	visit(new URL(entry, import.meta.url));
	return visited;
}

test('the pure page entries load in plain Node', async () => {
	const { resolveTheme, themeToCss, themeAttributes, nodeColorVars, fonts } =
		await import('@atmo-dev/kit/page-theme');
	const theme = resolveTheme({ preset: 'mono-1' });
	assert.equal(theme.preset, 'mono-1');
	assert.match(themeToCss(theme), /^:root \{/);
	assert.equal(typeof themeAttributes(theme), 'object');
	assert.deepEqual(nodeColorVars('not a colour'), {});
	assert.equal(fonts.geist.stylesheet, '@atmo-dev/kit/page-theme/fonts/geist.css');

	const page = await import('@atmo-dev/kit/page');
	const bundle = JSON.parse(
		readFileSync(require.resolve('@atmo-dev/kit/page/fixtures/multipage/bundle.json'), 'utf8')
	);
	const records = bundle.records.filter((record) => record.value.$type.startsWith('page.atmo.'));
	assert.ok(records.length >= 2);
	for (const record of records) assert.deepEqual(page.validateRecord(record.value), [], record.uri);
	const pages = records.filter((record) => record.value.$type === page.PAGE);
	const home = records.find((record) => record.value.$type === page.SITE).value.home;
	assert.equal(page.route(pages, home, '/blog')?.page.value.path, '/blog');
	assert.equal(page.isValidRecordKey(page.SITE, 'self'), true);
	assert.equal(page.isSafeUri('javascript:alert(1)'), false);
	assert.deepEqual(page.toColor('#000000'), { r: 0, g: 0, b: 0 });
	const lexicon = JSON.parse(
		readFileSync(require.resolve('@atmo-dev/kit/lexicons/page.atmo.page.json'), 'utf8')
	);
	assert.ok(lexicon.defs.main.record.properties.preset.knownValues.includes('list'));

	const sources = await import('@atmo-dev/kit/page-sources');
	assert.ok(sources.DEFAULT_ALLOWED_ORIGINS.includes('https://api.atmo.tools'));
	const calls = [];
	const fetch = async (url) => {
		calls.push(String(url));
		return new Response('{"ok":true}', { headers: { 'content-type': 'application/json' } });
	};
	const owner = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	// Fail closed: no `allowedOrigins`, no request.
	const refused = await sources.fetchJson(
		{ ownerDid: owner, fetch },
		'https://api.atmo.tools',
		'a.b.c'
	);
	assert.equal(refused.diagnostics[0].code, 'denied');
	assert.deepEqual(calls, []);
	const deps = sources.depRecorder();
	const reader = sources.sourceReader({
		ownerDid: owner,
		fetch,
		deps,
		allowedOrigins: sources.DEFAULT_ALLOWED_ORIGINS
	});
	const { result, attempts } = await sources.withoutGlobalFetch(() =>
		reader.fetchJson('https://api.atmo.tools', 'a.b.c', { q: 1 })
	);
	assert.equal(result.status, 'ok');
	assert.deepEqual(attempts, []);
	assert.deepEqual(deps.list(), [
		{ dep: { kind: 'external', origin: 'https://api.atmo.tools', method: 'a.b.c' }, status: 'ok' }
	]);

	// The save pipeline in plain Node, with a host that has no optional hook.
	const core = await import('@atmo-dev/kit/page-editor/core');
	const repo = new core.FakeRepo('did:plc:alice');
	const homeKey = '3mfx2cccccc2d';
	const doc = {
		did: 'did:plc:alice',
		origin: 'blank',
		site: {
			cid: null,
			value: { $type: page.SITE, home: `at://did:plc:alice/${page.PAGE}/${homeKey}` }
		},
		pages: [
			{
				rkey: homeKey,
				cid: null,
				value: { $type: page.PAGE, site: 'at://did:plc:alice/page.atmo.site/self', sections: [] }
			}
		],
		tasks: [],
		deleted: []
	};
	const saved = await core.saveDocument(repo.host(), doc);
	assert.equal(saved.result.error, undefined);
	assert.deepEqual(saved.result.written, [
		`at://did:plc:alice/${page.PAGE}/${homeKey}`,
		'at://did:plc:alice/page.atmo.site/self'
	]);
	assert.throws(() => core.parseSafeUrl('http://127.0.0.1/'));

	// The pure card halves: a new link card, and it reads back as itself.
	const link = core.coreCardForNew('link', { href: 'https://example.com/', title: 'Ex' });
	const made = core.newCardNode(
		link,
		{ href: 'https://example.com/', title: 'Ex' },
		{
			id: 'n1',
			page: homeKey,
			did: 'did:plc:alice'
		}
	);
	assert.deepEqual(made.node.content, {
		$type: 'page.atmo.content#link',
		uri: 'https://example.com/',
		title: 'Ex'
	});
	assert.equal(core.matchCoreCard(made.node)?.type, 'link');
	assert.ok(core.drawingSvg('[]', '').startsWith('<svg'));
});

test('plyr.fm page cards round-trip current IDs and legacy URLs through the published entries', async () => {
	const { URL_HANDLERS, coreCardForNew, newCardNode, matchCoreCard } =
		await import('@atmo-dev/kit/page-editor/core');
	const { readCard } = await import('@atmo-dev/kit/page-cards/match');
	const { parsePlyrLink } = await import('@atmo-dev/kit/plyr-data');
	const suffix = 'abcdefghijklmnopqrstuvwx.abc';
	const did = 'did:plc:abcdefghijklmnopqrstuvwx';
	for (const path of [
		`track/trk_${suffix}`,
		`album/alb_${suffix}`,
		`playlist/pls_${suffix}`,
		'track/873',
		'track/001',
		'track/0',
		'playlist/AB-cd-12',
		'album/artist.test/first%20album',
		'track/trk_opaque',
		'album/alb_opaque',
		'playlist/pls_opaque'
	]) {
		const type = path.startsWith('track/') ? 'plyr-fm' : 'plyr-fm-collection';
		const stored = `https://plyr.fm/${path}`;
		const href = `https://plyr.fm/embed/${path}`;
		const urls = [stored, href];
		if (path.startsWith('album/artist.'))
			urls.push('https://plyr.fm/u/artist.test/album/first%20album');
		if (path.startsWith('playlist/AB')) urls.push('https://plyr.fm/PLAYLIST/AB-cd-12');
		for (const uri of urls) {
			const settings = URL_HANDLERS[type].from(`${uri}?autoplay=1#test`);
			assert.deepEqual(settings, { href }, uri);
			const { node } = newCardNode(coreCardForNew(type, settings), settings, {
				id: 'card',
				page: 'p',
				did
			});
			assert.deepEqual(
				node.content,
				{ $type: 'page.atmo.content#embed', provider: 'plyrfm', uri: stored },
				uri
			);
			assert.equal(parsePlyrLink(node.content.uri)?.embed, href, uri);
			assert.equal(matchCoreCard(node, { did })?.type, type, uri);
			for (const source of [node.content.uri, uri]) {
				const result = readCard({ ...node, content: { ...node.content, uri: source } }, { did });
				assert.deepEqual(result, { kind: type, cardType: type, settings: { href } }, source);
			}
		}
	}
	for (const uri of [
		'https://plyr.fm/u/artist.test',
		'https://notplyr.fm/track/873',
		'https://plyr.fm/track/873/more'
	]) {
		const content = { $type: 'page.atmo.content#embed', provider: 'plyrfm', uri };
		assert.equal(readCard({ id: 'card', content }, { did }).kind, 'embedLink', uri);
	}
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
		const css = readFileSync(url, 'utf8');
		assert.doesNotMatch(css, /https?:/);
		// Every @import resolves: a sibling sheet, or a fontsource file the kit depends on.
		for (const [, target] of css.matchAll(/@import '([^']+)';/g)) {
			const resolved = target.startsWith('.')
				? fileURLToPath(new URL(target, url))
				: require.resolve(target);
			assert.ok(existsSync(resolved), `${id}.css imports ${target}`);
		}
	}
});

test('page code stays out of the main entry', () => {
	const main = graph('../dist/index.js');
	for (const href of main.keys()) assert.doesNotMatch(href, /\/dist\/page\//, href);
});

/** The utilities Tailwind generates for an app stylesheet in `root`. */
async function compileApp(root, css) {
	const { compile } = await import('@tailwindcss/node');
	const { Scanner } = await import('@tailwindcss/oxide');
	const compiler = await compile(css, { base: root, onDependency() {} });
	return compiler.build(new Scanner({ sources: compiler.sources }).scan());
}

test('page classes reach an app only through page.css', async () => {
	// A copy outside node_modules: like a linked kit or the kit's own site, where a global
	// `@source not './page'` would also drop page.css's own source.
	const root = mkdtempSync(join(tmpdir(), 'kit-page-css-'));
	try {
		symlinkSync(
			fileURLToPath(new URL('../node_modules', import.meta.url)),
			join(root, 'node_modules')
		);
		const dist = join(root, 'dist');
		cpSync(fileURLToPath(new URL('../dist', import.meta.url)), dist, { recursive: true });
		// Sentinels: a class in page code, and one in a non-page directory whose name starts with `pag`.
		writeFileSync(join(dist, 'page/theme/sentinel.js'), "export const c = 'grid-cols-[17]';");
		mkdirSync(join(dist, 'pages-sentinel'));
		writeFileSync(join(dist, 'pages-sentinel/x.js'), "export const c = 'grid-cols-[19]';");
		const app = (page) =>
			`@import 'tailwindcss';\n@import './dist/theme.css';\n${page ? "@import './dist/page/page.css';\n" : ''}`;

		const without = await compileApp(root, app(false));
		assert.doesNotMatch(without, /grid-cols-\\\[17\\\]/, 'page class without page.css');
		assert.match(without, /grid-cols-\\\[19\\\]/, 'non-page directory scanned');
		assert.match(without, /\.inline-flex\b/, 'kit components scanned');

		const withPage = await compileApp(root, app(true));
		assert.match(withPage, /grid-cols-\\\[17\\\]/, 'page class with page.css');
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test('render-only card matching pulls in no drawing renderer, hashing or editor code', async () => {
	const { matchCard } = await import('@atmo-dev/kit/page-cards/match');
	const node = { id: 'n', kind: 'leaf', content: { $type: 'page.atmo.content#text', text: 'Hi' } };
	assert.deepEqual(matchCard(node), {
		kind: 'text',
		cardType: 'text',
		settings: { text: 'Hi' },
		level: 'content'
	});
	for (const [href, source] of graph('../dist/page/cards/pure/match.js')) {
		assert.doesNotMatch(href, /\/(editor|drawing|kinds|cards)\.js$|\/editor\//, href);
		for (const specifier of specifiers(source)) {
			assert.doesNotMatch(
				specifier,
				/perfect-freehand|@noble\/hashes/,
				`${href} imports ${specifier}`
			);
		}
	}
});
