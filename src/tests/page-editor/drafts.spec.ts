/**
 * E4e: per-page drafts keyed by site and base CIDs, Reload with Reapply, and Overwrite.
 */
import { describe, expect, it } from 'vitest';
import type { DraftStore, PageDocument, PageNode } from '../../lib/page/index.js';
import {
	createPageEditor,
	draftKey,
	FakeRepo,
	openWithDrafts,
	saveDocument,
	type RecordDraft
} from '../../lib/page/editor/core/index.js';

const did = 'did:plc:alice';
const HOME = '3mfx2cccccc2d';
const MORE = '3mfx2cccccc3d';
const SITE = 'page.atmo.site';
const PAGE = 'page.atmo.page';

/** A `host.drafts` over a Map, as IndexedDB would hold it (values are copied). */
function memoryDrafts(): DraftStore & { data: Map<string, unknown> } {
	const data = new Map<string, unknown>();
	return {
		data,
		get: async (key) => structuredClone(data.get(key)),
		set: async (key, value) => void data.set(key, structuredClone(value)),
		delete: async (key) => void data.delete(key)
	};
}

const text = (id: string, value: string) =>
	({ id, kind: 'leaf', content: { $type: 'page.atmo.content#text', text: value } }) as PageNode;

/** A stored site of two pages in a repository, and the document as a host loads it. */
async function storedSite() {
	const repo = new FakeRepo(did);
	const site = { $type: SITE, home: `at://${did}/${PAGE}/${HOME}` };
	const page = (rkey: string, path: string, sections: PageNode[]) => ({
		$type: PAGE,
		site: `at://${did}/${SITE}/self`,
		path,
		sections
	});
	repo.seed(SITE, 'self', site);
	repo.seed(PAGE, HOME, page(HOME, '/', [text('a', 'Hello'), text('b', 'World')]));
	repo.seed(PAGE, MORE, page(MORE, '/more', [text('c', 'More')]));
	const load = async (): Promise<PageDocument> => {
		const read = (collection: string, rkey: string) => repo.records.get(`${collection}/${rkey}`)!;
		return {
			did,
			origin: 'stored',
			site: {
				cid: read(SITE, 'self').cid,
				value: structuredClone(read(SITE, 'self').value) as never
			},
			pages: [HOME, MORE].map((rkey) => ({
				rkey,
				cid: read(PAGE, rkey).cid,
				value: structuredClone(read(PAGE, rkey).value) as never
			})),
			tasks: [],
			deleted: []
		};
	};
	return { repo, load };
}

const textOf = (doc: PageDocument, rkey: string, id: string) =>
	(
		(doc.pages.find((p) => p.rkey === rkey)!.value.sections as PageNode[]).find((n) => n.id === id)
			?.content as { text: string } | undefined
	)?.text;

describe('drafts survive a reload', () => {
	it('edits are kept per page, keyed by site and base CID, and come back on open', async () => {
		const { repo, load } = await storedSite();
		const drafts = memoryDrafts();
		const host = repo.host({ drafts });
		const first = createPageEditor(host, await load());
		first.run('editCard', { page: HOME, node: 'a', settings: { text: 'Hello there' } });
		first.run('setSite', { patch: { name: 'Alice' } });
		await first.drafts.flush();

		const home = drafts.data.get(draftKey(did, PAGE, HOME)) as RecordDraft;
		expect(home).toMatchObject({
			did,
			rkey: HOME,
			collection: PAGE,
			base: repo.records.get(`${PAGE}/${HOME}`)!.cid
		});
		expect(home.calls).toHaveLength(1);
		expect(drafts.data.get(draftKey(did, SITE, 'self'))).toMatchObject({
			collection: SITE,
			rkey: 'self'
		});
		expect(drafts.data.has(draftKey(did, PAGE, MORE))).toBe(false);

		// The tab is closed and opened again.
		const second = createPageEditor(host, await load());
		const { applied, stale } = await second.restoreDrafts();
		expect(applied.map((d) => d.rkey).sort()).toEqual([HOME, 'self']);
		expect(stale).toEqual([]);
		expect(textOf(second.get().doc, HOME, 'a')).toBe('Hello there');
		expect(second.get().doc.site.value.name).toBe('Alice');
		expect(second.get().dirty).toBe(true);
		// Restored edits are ordinary edits: they undo.
		second.undo();
		second.undo();
		expect(textOf(second.get().doc, HOME, 'a')).toBe('Hello');
	});

	it('keeps only committed commands, even when the draft flushes during a gesture', async () => {
		const { repo, load } = await storedSite();
		const host = repo.host({ drafts: memoryDrafts() });
		const editor = createPageEditor(host, await load());
		editor.run('editCard', { page: HOME, node: 'a', settings: { text: 'Keep' } });
		await editor.drafts.flush();
		const drag = editor.transaction();
		drag.run('removeNode', { page: HOME, node: 'a' });
		await editor.drafts.flush();
		expect((await editor.drafts.list())[0].calls).toHaveLength(1);
		drag.cancel();
		await editor.drafts.flush();
		const reopened = createPageEditor(host, await load());
		expect((await reopened.restoreDrafts()).stale).toEqual([]);
		expect(textOf(reopened.get().doc, HOME, 'a')).toBe('Keep');
	});

	it('rewinds a flushed deletion, redoes it, and removes a fully undone restored draft', async () => {
		const { repo, load } = await storedSite();
		const host = repo.host({ drafts: memoryDrafts() });
		const editor = createPageEditor(host, await load());
		editor.run('editCard', { page: HOME, node: 'a', settings: { text: 'Keep' } });
		editor.run('removeNode', { page: HOME, node: 'a' });
		await editor.drafts.flush();
		editor.undo();
		await editor.drafts.flush();
		const remaining = await editor.drafts.list();
		expect(remaining[0].calls.map((c) => c.name)).toEqual(['editCard']);
		expect(textOf(openWithDrafts(await load(), remaining).doc, HOME, 'a')).toBe('Keep');
		editor.redo();
		await editor.drafts.flush();
		expect(
			textOf(openWithDrafts(await load(), await editor.drafts.list()).doc, HOME, 'a')
		).toBeUndefined();
		const reopened = createPageEditor(host, await load());
		await reopened.restoreDrafts();
		await reopened.drafts.flush();
		reopened.undo();
		await reopened.drafts.flush();
		expect(await reopened.drafts.list()).toEqual([]);
	});

	it('rewinds coalesced edits without losing older commands beyond the undo limit', async () => {
		const { repo, load } = await storedSite();
		const editor = createPageEditor(repo.host(), await load(), { historyLimit: 1 });
		editor.run('setPage', { rkey: HOME, patch: { title: 'Keep' } });
		for (const value of ['a', 'ab']) {
			const typing = editor.transaction({ key: 'typing' });
			typing.run('editCard', { page: HOME, node: 'a', settings: { text: value } });
			typing.commit();
			await editor.drafts.flush();
		}
		editor.undo();
		await editor.drafts.flush();
		expect((await editor.drafts.list())[0].calls.map((c) => c.name)).toEqual(['setPage']);
	});

	it('undo across a successful save is itself a draft, redo returns to the saved base', async () => {
		const { repo, load } = await storedSite();
		const editor = createPageEditor(repo.host(), await load());
		editor.run('removeNode', { page: HOME, node: 'a' });
		expect((await editor.save()).error).toBeUndefined();
		editor.undo();
		await editor.drafts.flush();
		expect(textOf(openWithDrafts(await load(), await editor.drafts.list()).doc, HOME, 'a')).toBe(
			'Hello'
		);
		editor.redo();
		await editor.drafts.flush();
		expect(await editor.drafts.list()).toEqual([]);
	});

	it('undo and redo of a cross-page move keep both drafts in sync', async () => {
		const { repo, load } = await storedSite();
		const editor = createPageEditor(repo.host(), await load());
		editor.run('moveNode', { page: HOME, toPage: MORE, node: 'a', index: 0 });
		await editor.drafts.flush();
		editor.undo();
		await editor.drafts.flush();
		expect(await editor.drafts.list()).toEqual([]);
		editor.redo();
		await editor.drafts.flush();
		const drafts = await editor.drafts.list();
		expect(drafts).toHaveLength(2);
		const state = openWithDrafts(await load(), drafts);
		expect(state.stale).toEqual([]);
		expect(textOf(state.doc, MORE, 'a')).toBe('Hello');
	});

	it.each([false, true])(
		'keeps edits on both sides of a move across two reloads (stale: %s)',
		async (stale) => {
			const { repo, load } = await storedSite();
			const host = repo.host({ drafts: memoryDrafts() });
			const first = createPageEditor(host, await load());
			first.run('setPage', { rkey: MORE, patch: { title: 'Keep' } });
			await first.drafts.flush(); // destination is first in the draft index
			first.run('moveNode', { page: HOME, toPage: MORE, node: 'a', index: 0 });
			first.run('editCard', { page: MORE, node: 'a', settings: { text: 'New work' } });
			await first.drafts.flush();
			if (stale) {
				const other = await load();
				other.pages[1].value.description = 'Another device';
				expect((await saveDocument(repo.host(), other)).result.error).toBeUndefined();
			}
			for (let i = 0; i < 2; i++) {
				const editor = createPageEditor(host, await load());
				const restored = await editor.restoreDrafts();
				expect(restored.stale).toHaveLength(stale ? 2 : 0);
				if (stale) {
					expect(editor.get().dirty).toBe(false);
					if (i === 0) continue;
					for (const draft of restored.stale)
						expect((await editor.reapply(draft)).dropped).toEqual([]);
					expect(editor.get().doc.pages[1].value.description).toBe('Another device');
				}
				expect(editor.get().doc.pages[1].value.title).toBe('Keep');
				expect(textOf(editor.get().doc, MORE, 'a')).toBe('New work');
				expect(textOf(editor.get().doc, HOME, 'a')).toBeUndefined();
				await editor.drafts.flush();
			}
			const last = createPageEditor(host, await load());
			expect((await last.restoreDrafts()).stale).toEqual([]);
			expect(textOf(last.get().doc, MORE, 'a')).toBe('New work');
		}
	);

	it('a conflicting move cannot retarget edits to a different card with the same id', async () => {
		const { repo, load } = await storedSite();
		const host = repo.host({ drafts: memoryDrafts() });
		const first = createPageEditor(host, await load());
		first.run('moveNode', { page: HOME, toPage: MORE, node: 'a', index: 0 });
		first.run('editCard', { page: MORE, node: 'a', settings: { text: 'New work' } });
		const original = await first.drafts.list();
		const other = await load();
		(other.pages[1].value.sections as PageNode[]).push(text('a', 'Different card'));
		expect((await saveDocument(repo.host(), other)).result.error).toBeUndefined();
		const next = createPageEditor(host, await load());
		const { stale } = await next.restoreDrafts();
		expect(stale).toHaveLength(2);
		const result = await next.reapply(stale[0]);
		expect(result.applied).toEqual([]);
		expect(result.dropped).toHaveLength(2);
		expect(textOf(next.get().doc, MORE, 'a')).toBe('Different card');
		expect(await next.drafts.list()).toEqual(original);
	});

	it('does not move another author’s card when a prerequisite insert fails', async () => {
		const { repo, load } = await storedSite();
		const host = repo.host({ drafts: memoryDrafts() });
		const first = createPageEditor(host, await load());
		const id = first.freeId(HOME);
		first.run('insertNode', { page: HOME, node: text(id, 'Mine') });
		first.run('moveNode', { page: HOME, toPage: MORE, node: id, index: 0 });
		first.run('editCard', { page: MORE, node: id, settings: { text: 'My edit' } });
		const original = await first.drafts.list();

		const other = createPageEditor(repo.host(), await load());
		expect(other.freeId(HOME)).toBe(id);
		other.run('insertNode', { page: HOME, node: text(id, 'Theirs') });
		expect((await other.save()).error).toBeUndefined();

		const next = createPageEditor(host, await load());
		const { stale } = await next.restoreDrafts();
		expect(stale).toHaveLength(2);
		for (const draft of stale) {
			const result = await next.reapply(draft);
			expect(result.applied).toEqual([]);
			expect(result.dropped).toHaveLength(3);
		}
		expect(next.get().dirty).toBe(false);
		expect((await next.save()).written).toEqual([]);
		const saved = await load();
		expect(textOf(saved, HOME, id)).toBe('Theirs');
		expect(textOf(saved, MORE, id)).toBeUndefined();
		expect(await next.drafts.list()).toEqual(original);
	});

	it('restores a move back to the original page after editing on the destination', async () => {
		const { repo, load } = await storedSite();
		const host = repo.host({ drafts: memoryDrafts() });
		const editor = createPageEditor(host, await load());
		editor.run('moveNode', { page: HOME, toPage: MORE, node: 'a', index: 0 });
		editor.run('editCard', { page: MORE, node: 'a', settings: { text: 'Edited away' } });
		editor.run('moveNode', { page: MORE, toPage: HOME, node: 'a', index: 0 });
		await editor.drafts.flush();
		const next = createPageEditor(host, await load());
		expect((await next.restoreDrafts()).stale).toEqual([]);
		expect(textOf(next.get().doc, HOME, 'a')).toBe('Edited away');
		next.undo();
		expect(await next.drafts.list()).toEqual([]);
	});

	it.each([false, true])(
		'retires a no-op Reapply but not a newer draft (newer: %s)',
		async (newer) => {
			const { repo, load } = await storedSite();
			const host = repo.host({ drafts: memoryDrafts() });
			const first = createPageEditor(host, await load());
			first.run('setPage', { rkey: MORE, patch: { title: 'Keep' } });
			await first.drafts.flush();
			const other = await load();
			other.pages[1].value.title = 'Keep';
			expect((await saveDocument(repo.host(), other)).result.error).toBeUndefined();
			const next = createPageEditor(host, await load());
			const { stale } = await next.restoreDrafts();
			expect(stale).toHaveLength(1);
			if (newer) next.run('setPage', { rkey: MORE, patch: { description: 'Later' } });
			await next.reapply(stale[0]);
			const left = await next.drafts.list();
			expect(left).toHaveLength(newer ? 1 : 0);
			if (newer) expect(left[0].value.description).toBe('Later');
		}
	);

	it('recreates a deleted page on undo after save, including across reload', async () => {
		const { repo, load } = await storedSite();
		const host = repo.host({ drafts: memoryDrafts() });
		const doc = await load();
		const editor = createPageEditor(host, doc);
		editor.run('removePage', { rkey: MORE });
		expect((await editor.save()).error).toBeUndefined();
		expect(repo.get(PAGE, MORE)).toBeUndefined();
		const stored = editor.get().doc;
		editor.undo();
		expect(editor.get().doc.pages[1].cid).toBeNull();
		await editor.drafts.flush();
		const next = createPageEditor(host, stored);
		expect((await next.restoreDrafts()).stale).toEqual([]);
		expect(textOf(next.get().doc, MORE, 'c')).toBe('More');
		expect((await next.save()).error).toBeUndefined();
		expect(repo.get(PAGE, MORE)).toBeDefined();
	});

	it('does not drop a later revision written by another editor during publication', async () => {
		const { repo, load } = await storedSite();
		const host = repo.host({ drafts: memoryDrafts() });
		const first = createPageEditor(host, await load());
		const second = createPageEditor(host, await load());
		first.run('setPage', { rkey: HOME, patch: { title: 'Ready' } });
		await first.drafts.flush();
		const put = host.repo.putRecord!;
		host.repo.putRecord = async (input) => {
			second.run('setPage', { rkey: HOME, patch: { title: 'Later' } });
			second.run('setPage', { rkey: MORE, patch: { title: 'Unrelated' } });
			await second.drafts.flush();
			return put(input);
		};
		expect((await first.save()).error).toBeUndefined();
		const remaining = await second.drafts.list();
		expect(remaining.map((d) => d.value.title)).toEqual(['Later', 'Unrelated']);
	});

	it('retires the last flushed revision even with several synchronous history actions', async () => {
		const { repo, load } = await storedSite();
		const editor = createPageEditor(repo.host(), await load());
		editor.run('setPage', { rkey: HOME, patch: { title: 'First' } });
		await editor.drafts.flush();
		editor.run('setPage', { rkey: HOME, patch: { title: 'Second' } });
		editor.undo();
		editor.undo();
		expect(await editor.drafts.list()).toEqual([]);
	});

	it('a save drops the drafts of what it stored', async () => {
		const { repo, load } = await storedSite();
		const drafts = memoryDrafts();
		const editor = createPageEditor(repo.host({ drafts }), await load());
		editor.run('editCard', { page: HOME, node: 'a', settings: { text: 'Saved' } });
		await editor.drafts.flush();
		expect(drafts.data.has(draftKey(did, PAGE, HOME))).toBe(true);
		const result = await editor.save();
		expect(result.error).toBeUndefined();
		expect(drafts.data.has(draftKey(did, PAGE, HOME))).toBe(false);
		expect(await editor.drafts.list()).toEqual([]);
	});

	it('a draft whose base CID no longer matches opens as stale, and the page as stored', async () => {
		const { repo, load } = await storedSite();
		const drafts = memoryDrafts();
		const first = createPageEditor(repo.host({ drafts }), await load());
		first.run('editCard', { page: HOME, node: 'a', settings: { text: 'Mine' } });
		await first.drafts.flush();
		// Another device saves the home page meanwhile.
		const other = await load();
		(other.pages[0].value.sections as PageNode[])[1] = text('b', 'Theirs');
		await saveDocument(repo.host(), other);

		const second = createPageEditor(repo.host({ drafts }), await load());
		const { applied, stale } = await second.restoreDrafts();
		expect(applied).toEqual([]);
		expect(stale.map((d) => d.rkey)).toEqual([HOME]);
		expect(textOf(second.get().doc, HOME, 'a')).toBe('Hello');
		expect(textOf(second.get().doc, HOME, 'b')).toBe('Theirs');
		expect(second.get().dirty).toBe(false);

		// "Reapply your changes": the commands on the new version, one undo step.
		const result = await second.reapply(stale[0]);
		expect(result.dropped).toEqual([]);
		expect(textOf(second.get().doc, HOME, 'a')).toBe('Mine');
		expect(textOf(second.get().doc, HOME, 'b')).toBe('Theirs');
		// Unsaved again, now on the new base.
		await second.drafts.flush();
		expect((await second.drafts.list()).map((d) => d.base)).toEqual([
			repo.records.get(`${PAGE}/${HOME}`)!.cid
		]);
		second.undo();
		expect(textOf(second.get().doc, HOME, 'a')).toBe('Hello');
	});

	it('openWithDrafts ignores drafts of another account', async () => {
		const { load } = await storedSite();
		const doc = await load();
		const foreign = {
			v: 1,
			did: 'did:plc:mallory',
			rkey: HOME,
			collection: PAGE,
			base: doc.pages[0].cid,
			calls: [{ name: 'removeNode', args: { page: HOME, node: 'a' } }],
			value: {},
			at: ''
		} as RecordDraft;
		expect(openWithDrafts(doc, [foreign])).toEqual({ doc, applied: [], stale: [] });
	});
});

describe('conflicts', () => {
	/** An editor with an edit on HOME, and another device that changed HOME meanwhile. */
	async function conflicted(theirs: (doc: PageDocument) => void) {
		const { repo, load } = await storedSite();
		const drafts = memoryDrafts();
		const editor = createPageEditor(repo.host({ drafts }), await load());
		editor.run('editCard', { page: HOME, node: 'a', settings: { text: 'Mine' } });
		editor.run('editCard', { page: MORE, node: 'c', settings: { text: 'More, mine' } });
		const other = await load();
		theirs(other);
		const saved = await saveDocument(repo.host(), other);
		expect(saved.result.error).toBeUndefined();
		const result = await editor.save();
		expect(result.error).toMatchObject({ kind: 'conflict', pages: [HOME] });
		return { repo, load, editor, drafts };
	}

	it('Reload keeps the edits as drafts; the conflicted page is reapplied, the other applied', async () => {
		const { load, editor, repo } = await conflicted((doc) => {
			(doc.pages[0].value.sections as PageNode[]).push(text('new', 'Theirs'));
		});
		const { applied, stale } = await editor.reload(load);
		// MORE was not changed elsewhere: its draft is on its base and applied right away.
		expect(applied.map((d) => d.rkey)).toEqual([MORE]);
		expect(textOf(editor.get().doc, MORE, 'c')).toBe('More, mine');
		// HOME was: its draft is stale; the page shows their version until Reapply.
		expect(stale.map((d) => d.rkey)).toEqual([HOME]);
		expect(textOf(editor.get().doc, HOME, 'new')).toBe('Theirs');
		expect(textOf(editor.get().doc, HOME, 'a')).toBe('Hello');
		await editor.reapply(stale[0]);
		expect(textOf(editor.get().doc, HOME, 'a')).toBe('Mine');
		expect(textOf(editor.get().doc, HOME, 'new')).toBe('Theirs');
		const result = await editor.save();
		expect(result.error).toBeUndefined();
		expect(JSON.stringify(repo.get(PAGE, HOME))).toContain('Mine');
		expect(JSON.stringify(repo.get(PAGE, HOME))).toContain('Theirs');
		expect(await editor.drafts.list()).toEqual([]);
	});

	it('Reapply drops commands whose target is gone, and lists them', async () => {
		const { load, editor } = await conflicted((doc) => {
			doc.pages[0].value.sections = [text('b', 'World')];
		});
		const { stale } = await editor.reload(load);
		const result = await editor.reapply(stale.find((d) => d.rkey === HOME)!);
		expect(result.applied).toEqual([]);
		expect(result.dropped).toHaveLength(1);
		expect(result.dropped[0].call).toMatchObject({ name: 'editCard', args: { node: 'a' } });
		expect(textOf(editor.get().doc, HOME, 'a')).toBeUndefined();
	});

	it('Overwrite saves over the other version, swapping on the CIDs read now', async () => {
		const { editor, repo } = await conflicted((doc) => {
			doc.pages[0].value.title = 'Theirs';
		});
		const result = await editor.overwrite();
		expect(result.error).toBeUndefined();
		const stored = repo.get(PAGE, HOME)!;
		expect(stored.title).toBeUndefined();
		expect(JSON.stringify(stored)).toContain('Mine');
		expect(JSON.stringify(repo.get(PAGE, MORE))).toContain('More, mine');
		expect(editor.get().dirty).toBe(false);
	});

	it('Overwrite writes only what this tab changed: another tab’s newer pages stay', async () => {
		const { repo, load } = await storedSite();
		const editor = createPageEditor(repo.host(), await load());
		editor.run('editCard', { page: HOME, node: 'a', settings: { text: 'Mine' } });
		// Another tab edits both pages and the site.
		const other = await load();
		other.pages[0].value.title = 'Theirs';
		(other.pages[1].value.sections as PageNode[])[0] = text('c', 'More, theirs');
		other.site.value = { ...other.site.value, name: 'Their name' };
		expect((await saveDocument(repo.host(), other)).result.error).toBeUndefined();
		expect((await editor.save()).error).toMatchObject({ kind: 'conflict', pages: [HOME] });

		const result = await editor.overwrite();
		expect(result.error).toBeUndefined();
		expect(result.written).toEqual([`at://${did}/${PAGE}/${HOME}`]);
		expect(JSON.stringify(repo.get(PAGE, HOME))).toContain('Mine');
		expect(JSON.stringify(repo.get(PAGE, MORE))).toContain('More, theirs');
		expect(repo.get(SITE, 'self')!.name).toBe('Their name');
	});

	it('Overwrite of a page deleted elsewhere writes it as new', async () => {
		const { editor, repo } = await conflicted((doc) => {
			doc.pages[0].value.title = 'Theirs';
		});
		repo.records.delete(`${PAGE}/${HOME}`);
		const result = await editor.overwrite();
		expect(result.error).toBeUndefined();
		expect(JSON.stringify(repo.get(PAGE, HOME))).toContain('Mine');
	});
});

describe('without host.drafts', () => {
	it('Reload after a conflict keeps the edits in memory and offers Reapply', async () => {
		const { repo, load } = await storedSite();
		const editor = createPageEditor(repo.host(), await load());
		editor.run('editCard', { page: HOME, node: 'a', settings: { text: 'Mine' } });
		const other = await load();
		other.pages[0].value.title = 'Theirs';
		await saveDocument(repo.host(), other);
		expect((await editor.save()).error).toMatchObject({ kind: 'conflict' });
		const { stale } = await editor.reload(load);
		expect(stale.map((d) => d.rkey)).toEqual([HOME]);
		await editor.reapply(stale[0]);
		expect(textOf(editor.get().doc, HOME, 'a')).toBe('Mine');
		expect(editor.get().doc.pages[0].value.title).toBe('Theirs');
	});

	it('edits still work; drafts are held in memory only, and a save clears them', async () => {
		const { repo, load } = await storedSite();
		const editor = createPageEditor(repo.host(), await load());
		editor.run('editCard', { page: HOME, node: 'a', settings: { text: 'x' } });
		await editor.drafts.flush();
		expect((await editor.drafts.list()).map((d) => d.rkey)).toEqual([HOME]);
		expect((await editor.save()).error).toBeUndefined();
		expect(await editor.drafts.list()).toEqual([]);
	});
});
