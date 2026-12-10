/**
 * E4d: page, navigation and section edits as commands (`editCalls`): each runs through the editor
 * with one undo step that restores the document exactly; `startSite`; no section headings;
 * `capabilities`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pageIssues, siteIssues, type PageDocument } from '../../lib/page/index.js';
import {
	addPage,
	addDraftSection,
	applyCommand,
	blankDocument,
	capabilities,
	createPageEditor,
	deletePage,
	editCalls,
	FakeRepo,
	isBlank,
	moveNavigation,
	newSection,
	openPostsHere,
	postLists,
	setDraftHome,
	setSource,
	startSite,
	writeText
} from '../../lib/page/editor/core/index.js';

const did = 'did:plc:alice';
const HOME = '3mfaaaaaaaa22';
const keys = ['3mfaaaaaaaa2a', '3mfaaaaaaaa2b', '3mfaaaaaaaa2c'];

const valid = (doc: PageDocument) => {
	for (const page of doc.pages) expect(pageIssues(page.value, did), page.rkey).toEqual([]);
	expect(siteIssues(doc.site.value, did)).toEqual([]);
};

function editor(doc: PageDocument = blankDocument(did, HOME)) {
	return createPageEditor(new FakeRepo(did).host(), doc);
}

/** Runs a draft edit through the editor as one step; checks undo gives the document back. */
function step<T>(e: ReturnType<typeof editor>, edit: Parameters<typeof editCalls<T>>[1]) {
	const before = JSON.stringify(e.get().doc);
	const { calls, result } = editCalls(e.get().doc, edit);
	const { failed } = e.runAll(calls);
	expect(failed).toEqual([]);
	const after = JSON.stringify(e.get().doc);
	e.undo();
	expect(JSON.stringify(e.get().doc)).toBe(before);
	e.redo();
	expect(JSON.stringify(e.get().doc)).toBe(after);
	return result;
}

describe('a new site', () => {
	it('is blank until startSite picks the first page', () => {
		const doc = blankDocument(did, HOME);
		expect(isBlank(doc)).toBe(true);
		expect(capabilities(doc).blank).toBe(true);
		valid(doc);
	});

	it.each([
		['bento', 'bento', ['profile']],
		['links', 'links', ['profile']],
		['sections', 'sections', ['profile']],
		['posts', 'list', ['profile', 'posts']],
		['multipage', 'bento', ['profile']]
	] as const)('startSite %s stores preset %s', (kind, preset, sections) => {
		const e = editor();
		step(e, (draft) => startSite(draft, kind, keys[0]));
		const page = e.get().doc.pages[0];
		expect(page.value.preset).toBe(preset);
		expect((page.value.sections ?? []).map((node) => node.id)).toEqual(sections);
		expect(isBlank(e.get().doc)).toBe(false);
		valid(e.get().doc);
		if (kind === 'posts') {
			// The post page, and the list opening on it.
			expect(e.get().doc.pages.map((p) => p.value.path)).toEqual(['/', '/posts/:rkey']);
		}
		// Asked once.
		expect(() => editCalls(e.get().doc, (draft) => startSite(draft, 'links'))).toThrow();
	});
});

describe('pages and navigation as commands', () => {
	it('adds pages with a menu that leads home; one undo step each', () => {
		const e = editor();
		step(e, (draft) => startSite(draft, 'bento'));
		step(e, (draft) => addPage(draft, { title: 'About', path: '/about' }, keys[0]));
		step(e, (draft) =>
			addPage(draft, { title: 'Blog', path: '/writing', kind: 'posts' }, keys[1], keys[2])
		);
		const doc = e.get().doc;
		expect(doc.pages.map((p) => p.value.path)).toEqual([
			'/',
			'/about',
			'/writing',
			'/writing/:rkey'
		]);
		expect(doc.site.value.navigation?.map((item) => item.label)).toEqual(['Home', 'About', 'Blog']);
		valid(doc);
	});

	it('deletes a page with its post page and menu item; the stored CID comes back on undo', () => {
		const doc = blankDocument(did, HOME);
		let current = doc;
		const run = (edit: Parameters<typeof editCalls>[1]) => {
			for (const call of editCalls(current, edit).calls) {
				const outcome = applyCommand(current, call.name, call.args as never);
				if ('error' in outcome) throw new Error(outcome.error.message);
				current = outcome.doc;
			}
		};
		run((draft) => startSite(draft, 'bento'));
		run((draft) =>
			addPage(draft, { title: 'Blog', path: '/writing', kind: 'posts' }, keys[0], keys[1])
		);
		// As if stored.
		current = { ...current, pages: current.pages.map((p) => ({ ...p, cid: `cid-${p.rkey}` })) };
		const e = editor(current);
		step(e, (draft) => deletePage(draft, keys[0]));
		const after = e.get().doc;
		expect(after.pages.map((p) => p.rkey)).toEqual([HOME]);
		expect(after.deleted).toEqual([
			{ rkey: keys[0], cid: `cid-${keys[0]}` },
			{ rkey: keys[1], cid: `cid-${keys[1]}` }
		]);
		expect(after.site.value.navigation?.map((item) => item.label)).toEqual(['Home']);
	});

	it('home, menu order and post pages', () => {
		const e = editor();
		step(e, (draft) => startSite(draft, 'bento'));
		step(e, (draft) => addPage(draft, { title: 'About', path: '/about' }, keys[0]));
		step(e, (draft) => setDraftHome(draft, keys[0]));
		expect(e.get().doc.site.value.home).toBe(`at://${did}/page.atmo.page/${keys[0]}`);
		expect(e.get().doc.pages.find((p) => p.rkey === HOME)!.value.path).toBe('/about');
		step(e, (draft) => moveNavigation(draft, 1, 0));
		expect(e.get().doc.site.value.navigation?.map((item) => item.label)).toEqual(['About', 'Home']);
		step(e, (draft) => {
			const page = draft.pages.find((p) => p.rkey === keys[0])!;
			const list = newSection(page.value, 'list');
			setSource(list, 'blog', { did });
			addDraftSection(page.value, list);
			openPostsHere(draft, page, postLists(page)[0], keys[1]);
		});
		expect(e.get().doc.pages.map((p) => p.value.path)).toContain('/posts/:rkey');
		valid(e.get().doc);
	});

	it('section edits: add, edit text, move; only the page changes', () => {
		const e = editor();
		step(e, (draft) => startSite(draft, 'sections'));
		const site = e.get().doc.site;
		step(e, (draft) => {
			const value = draft.pages[0].value;
			const text = newSection(value, 'text');
			writeText(text, 'Hello **world**');
			addDraftSection(value, text);
			addDraftSection(value, newSection(value, 'links'), 1);
		});
		expect(e.get().doc.pages[0].value.sections?.map((n) => n.id)).toEqual([
			'profile',
			'links',
			'text'
		]);
		expect(e.get().doc.site).toBe(site);
		valid(e.get().doc);
	});

	it('an edit that throws changes nothing', () => {
		const e = editor();
		const before = e.get().doc;
		expect(() =>
			editCalls(before, (draft) => addPage(draft, { title: 'x', path: '/edit' }, keys[0]))
		).toThrow();
		expect(e.get().doc).toBe(before);
	});
});

describe('no section headings (Florian)', () => {
	it('a section cannot get a label; a stored one can be removed; cards keep labels', () => {
		const e = editor();
		step(e, (draft) => startSite(draft, 'sections'));
		step(e, (draft) =>
			addDraftSection(draft.pages[0].value, newSection(draft.pages[0].value, 'text'))
		);
		expect(
			e.run('setStyle', { page: HOME, node: 'text', style: {}, label: 'About' })
		).toMatchObject({
			error: { code: 'invalid' }
		});
		const doc = structuredClone(e.get().doc);
		(doc.pages[0].value.sections![1] as { label?: string }).label = 'Stored';
		const stored = editor(doc);
		expect(
			stored.run('setStyle', { page: HOME, node: 'text', style: {}, label: null })
		).not.toHaveProperty('error');
		expect(stored.get().doc.pages[0].value.sections![1]).not.toHaveProperty('label');
	});

	it('Blento’s setLabel for sections is gone', async () => {
		const edit = await import('../../lib/page/editor/core/edit/index.js');
		expect('setLabel' in edit).toBe(false);
	});
});

describe('capabilities', () => {
	it('derives what a site uses from its records', () => {
		const e = editor();
		step(e, (draft) => startSite(draft, 'bento'));
		let caps = capabilities(e.get().doc);
		expect(caps).toMatchObject({
			blank: false,
			sections: false,
			pages: false,
			navigation: false,
			theme: false
		});
		step(e, (draft) => {
			const value = draft.pages[0].value;
			addDraftSection(value, newSection(value, 'grid'));
			addDraftSection(value, newSection(value, 'text'));
		});
		step(e, (draft) => addPage(draft, { title: 'About', path: '/about' }, keys[0]));
		e.run('setTheme', { theme: { preset: 'mono-1' } as never });
		caps = capabilities(e.get().doc);
		expect(caps).toMatchObject({ sections: true, pages: true, navigation: true, theme: true });
		expect(caps.kinds).toMatchObject({ grid: true, text: true, links: false });
	});

	it('the fixtures', () => {
		const load = (name: string) => {
			const bundle = JSON.parse(
				readFileSync(
					new URL(`../../lib/page/fixtures/${name}/bundle.json`, import.meta.url),
					'utf8'
				)
			) as { did: string; records: { uri: string; value: never }[] };
			const site = bundle.records.find((r) => r.uri.endsWith('/page.atmo.site/self'))!;
			return {
				did: bundle.did,
				origin: 'stored',
				site: { cid: 'c', value: site.value },
				pages: bundle.records
					.filter((r) => r.uri.includes('/page.atmo.page/'))
					.map((r) => ({ rkey: r.uri.split('/').pop()!, cid: 'c', value: r.value })),
				tasks: [],
				deleted: []
			} as PageDocument;
		};
		expect(capabilities(load('linktree'))).toMatchObject({ pages: false, kinds: { links: true } });
		expect(capabilities(load('multipage'))).toMatchObject({
			pages: true,
			navigation: true,
			itemPages: true
		});
		expect(capabilities(load('sections')).sections).toBe(true);
	});
});
