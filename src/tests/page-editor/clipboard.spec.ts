/** E4b: selection and the clipboard. */
import { describe, expect, it } from 'vitest';
import { validateRecord, type PageDocument, type PageNode } from '../../lib/page/index.js';
import {
	applyCalls,
	CLIPBOARD_MIME,
	copySelection,
	createPageEditor,
	FakeRepo,
	pasteFile,
	pasteNodes,
	pasteUrl,
	readClipboard,
	removeSelection,
	saveDocument,
	selectAll,
	selectedNodes,
	selectNode
} from '../../lib/page/editor/core/index.js';

const did = 'did:plc:alice';
const other = 'did:plc:bob';
const HOME = '3mfx2cccccc2d';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const blob = (link: string) => ({
	$type: 'blob',
	ref: { $link: link },
	mimeType: 'image/png',
	size: 3
});

function doc(owner = did): PageDocument {
	return {
		did: owner,
		origin: 'stored',
		site: {
			cid: 'bafysite',
			value: { $type: 'page.atmo.site', home: `at://${owner}/page.atmo.page/${HOME}` }
		},
		pages: [
			{
				rkey: HOME,
				cid: 'bafypage',
				value: {
					$type: 'page.atmo.page',
					site: `at://${owner}/page.atmo.site/self`,
					path: '/',
					sections: [
						{
							id: 'links',
							kind: 'container',
							layout: { $type: 'page.atmo.layout#flow' },
							children: [
								{
									id: 'a',
									kind: 'leaf',
									content: {
										$type: 'page.atmo.content#link',
										uri: 'https://a.example/',
										title: 'A & B'
									}
								},
								{
									id: 'photo',
									kind: 'leaf',
									content: {
										$type: 'page.atmo.content#image',
										image: blob('bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy'),
										alt: 'Photo'
									}
								},
								{
									id: 'card',
									kind: 'leaf',
									content: {
										$type: 'page.atmo.content#link',
										uri: 'https://c.example/',
										title: 'C',
										image: {
											image: blob('bafkreie44kr65ashqgqus4yrss2i7ecutatyqxrgermsmj45hh3syammay')
										}
									},
									presentation: { $type: 'page.atmo.presentation#image' }
								}
							]
						} as PageNode,
						{
							id: 'note',
							kind: 'leaf',
							content: { $type: 'page.atmo.content#text', text: 'Hello' }
						} as PageNode
					]
				}
			}
		],
		tasks: [
			{
				kind: 'uploadImage',
				page: HOME,
				node: 'a',
				field: 'content.image',
				url: 'https://a.example/og.png'
			}
		],
		deleted: []
	};
}

const sections = (d: PageDocument) => d.pages[0].value.sections as PageNode[];
const links = (d: PageDocument) => sections(d)[0].children as PageNode[];

describe('selection', () => {
	it('lists the selected nodes in page order; a selected container covers its children', () => {
		const d = doc();
		expect(selectedNodes(d, { page: HOME, nodes: ['note', 'a'] }).map((n) => n.id)).toEqual([
			'a',
			'note'
		]);
		expect(selectedNodes(d, { page: HOME, nodes: ['a', 'links'] }).map((n) => n.id)).toEqual([
			'links'
		]);
		expect(selectedNodes(d, { page: HOME, nodes: ['gone'] })).toEqual([]);
	});

	it('replace, toggle and add', () => {
		let s = selectNode(null, HOME, 'a');
		expect(s).toEqual({ page: HOME, nodes: ['a'], focus: { node: 'a' } });
		s = selectNode(s, HOME, 'note', 'add');
		expect(s.nodes).toEqual(['a', 'note']);
		s = selectNode(s, HOME, 'note', 'toggle');
		expect(s).toEqual({ page: HOME, nodes: ['a'] });
		expect(selectAll(doc(), HOME)?.nodes).toEqual(['links', 'note']);
		expect(selectAll(doc(), HOME, 'links')?.nodes).toEqual(['a', 'photo', 'card']);
	});

	it('removing the selection is one undo step', () => {
		const editor = createPageEditor(new FakeRepo(did).host(), doc());
		const start = JSON.stringify(editor.get().doc);
		editor.select({ page: HOME, nodes: ['a', 'note'] });
		editor.runAll(removeSelection(editor.get().doc, editor.get().selection));
		expect(sections(editor.get().doc).map((n) => n.id)).toEqual(['links']);
		expect(editor.get().doc.tasks).toEqual([]);
		expect(editor.get().selection?.nodes).toEqual([]);
		editor.undo();
		expect(JSON.stringify(editor.get().doc)).toBe(start);
	});
});

describe('copy', () => {
	it('copies nodes with their tasks, and text and HTML for other apps', () => {
		const data = copySelection(doc(), { page: HOME, nodes: ['a', 'note'] })!;
		const payload = readClipboard(data[CLIPBOARD_MIME])!;
		expect(payload).toMatchObject({ $type: 'page.atmo.clipboard', did });
		expect(payload.nodes.map((n) => n.id)).toEqual(['a', 'note']);
		expect(payload.tasks).toHaveLength(1);
		expect(data['text/plain']).toBe('A & B\nHello');
		expect(data['text/html']).toBe(
			'<ul><li><a href="https://a.example/">A &amp; B</a></li><li>Hello</li></ul>'
		);
		expect(copySelection(doc(), null)).toBeNull();
	});

	it('readClipboard refuses anything that is not a payload', () => {
		for (const text of [
			'',
			'hello',
			'{}',
			'{"$type":"page.atmo.clipboard","did":1,"nodes":[]}',
			'{"$type":"page.atmo.clipboard","did":"x","nodes":[{}]}'
		]) {
			expect(readClipboard(text)).toBeNull();
		}
	});
});

describe('paste', () => {
	it('pasted nodes get new ids, on this page, with their tasks', () => {
		const d = doc();
		const payload = readClipboard(
			copySelection(d, { page: HOME, nodes: ['links'] })![CLIPBOARD_MIME]
		)!;
		const { calls, ids, skipped } = pasteNodes(d, payload, { page: HOME, index: 1 });
		expect(skipped).toEqual([]);
		expect(ids).toEqual(['links-2']);
		const next = applyCalls(d, calls).doc;
		const pasted = sections(next)[1];
		expect(pasted.id).toBe('links-2');
		expect((pasted.children as PageNode[]).map((n) => n.id)).toEqual(['a-2', 'photo-2', 'card-2']);
		expect(next.tasks.map((t) => t.node)).toEqual(['a', 'a-2']);
		expect(validateRecord(next.pages[0].value)).toEqual([]);
	});

	it('pastes into a container at an index; one undo step removes it all', () => {
		const editor = createPageEditor(new FakeRepo(did).host(), doc());
		const start = JSON.stringify(editor.get().doc);
		const payload = readClipboard(
			copySelection(editor.get().doc, { page: HOME, nodes: ['note', 'a'] })![CLIPBOARD_MIME]
		)!;
		const { calls } = pasteNodes(editor.get().doc, payload, {
			page: HOME,
			parent: 'links',
			index: 0
		});
		editor.runAll(calls);
		expect(links(editor.get().doc).map((n) => n.id)).toEqual([
			'a-2',
			'note-2',
			'a',
			'photo',
			'card'
		]);
		editor.undo();
		expect(JSON.stringify(editor.get().doc)).toBe(start);
	});

	it('blobs of another repository become uploadImage tasks with fetchExternal', () => {
		const theirs = doc(other);
		const payload = readClipboard(
			copySelection(theirs, { page: HOME, nodes: ['photo', 'card'] })![CLIPBOARD_MIME]
		)!;
		const mine = doc();
		const { calls, skipped } = pasteNodes(
			mine,
			payload,
			{ page: HOME },
			{
				canFetchExternal: true,
				blobUrl: (owner, b) =>
					`https://pds.example/xrpc/com.atproto.sync.getBlob?did=${owner}&cid=${b.ref.$link}`
			}
		);
		expect(skipped).toEqual([]);
		const next = applyCalls(mine, calls).doc;
		expect(JSON.stringify(next.pages[0].value.sections!.slice(2))).not.toContain('"blob"');
		expect(next.tasks.slice(1)).toEqual([
			{
				kind: 'uploadImage',
				page: HOME,
				node: 'photo-2',
				field: 'content.image',
				url: `https://pds.example/xrpc/com.atproto.sync.getBlob?did=${other}&cid=bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy`
			},
			{
				kind: 'uploadImage',
				page: HOME,
				node: 'card-2',
				field: 'content.image',
				url: `https://pds.example/xrpc/com.atproto.sync.getBlob?did=${other}&cid=bafkreie44kr65ashqgqus4yrss2i7ecutatyqxrgermsmj45hh3syammay`
			}
		]);
		expect(validateRecord(next.pages[0].value)).toEqual([]);
	});

	it('without fetchExternal another account’s image is dropped; the node keeps its link', () => {
		const theirs = doc(other);
		const payload = readClipboard(
			copySelection(theirs, { page: HOME, nodes: ['photo', 'card'] })![CLIPBOARD_MIME]
		)!;
		const mine = doc();
		const { calls, skipped } = pasteNodes(mine, payload, { page: HOME });
		expect(skipped).toHaveLength(2);
		const next = applyCalls(mine, calls).doc;
		const [photo, card] = sections(next).slice(2);
		expect(photo.content).toEqual({ $type: 'page.atmo.content#text', text: 'Image' });
		expect(card.content).toEqual({
			$type: 'page.atmo.content#link',
			uri: 'https://c.example/',
			title: 'C'
		});
		expect(JSON.stringify(next.pages[0].value.sections!.slice(2))).not.toContain('"blob"');
		expect(validateRecord(next.pages[0].value)).toEqual([]);
	});

	it('the same account’s blobs are kept', () => {
		const d = doc();
		const payload = readClipboard(
			copySelection(d, { page: HOME, nodes: ['photo'] })![CLIPBOARD_MIME]
		)!;
		const next = applyCalls(d, pasteNodes(d, payload, { page: HOME }).calls).doc;
		expect(sections(next)[2].content).toEqual(links(d)[1].content);
	});

	it('a URL becomes a card through fromUrl', () => {
		const d = doc();
		const call = pasteUrl(d, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', {
			page: HOME,
			id: 'yt'
		})!;
		const next = applyCalls(d, [call]).doc;
		expect(sections(next)[2]).toMatchObject({
			id: 'yt',
			content: { $type: 'page.atmo.content#embed', provider: 'youtube' }
		});
		expect(pasteUrl(d, 'javascript:alert(1)', { page: HOME, id: 'x' })).toBeNull();
		expect(pasteUrl(d, 'not a url', { page: HOME, id: 'x' })).toBeNull();
		expect(
			applyCalls(d, [pasteUrl(d, 'https://example.com/', { page: HOME, id: 'l' })!]).doc.pages[0]
				.value.sections![2]
		).toMatchObject({
			content: { $type: 'page.atmo.content#link', uri: 'https://example.com/' }
		});
	});

	it('a dropped image file becomes an image card, uploaded by the save from its blob: URL', async () => {
		const repo = new FakeRepo(did);
		const d = { ...doc(), tasks: [] };
		const url = URL.createObjectURL(new Blob([PNG], { type: 'image/png' }));
		const call = pasteFile(d, { type: 'image/png', name: 'a.png' }, url, {
			page: HOME,
			id: 'drop'
		})!;
		const next = applyCalls(d, [call]).doc;
		expect(next.tasks).toEqual([
			{ kind: 'uploadImage', page: HOME, node: 'drop', field: 'content.image', url }
		]);
		repo.seedBlob(new Uint8Array([1, 2, 3]), 'image/png');
		for (const link of [
			'bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy',
			'bafkreie44kr65ashqgqus4yrss2i7ecutatyqxrgermsmj45hh3syammay'
		])
			repo.blobs.set(link, { bytes: PNG, mimeType: 'image/png' });
		const { result, saved } = await saveDocument(repo.host(), {
			...next,
			site: { ...next.site, cid: null },
			pages: next.pages.map((p) => ({ ...p, cid: null })),
			origin: 'blank'
		});
		expect(result.error).toBeUndefined();
		const node = (saved!.pages[0].value.sections as PageNode[]).find((n) => n.id === 'drop')!;
		expect(node.content).toMatchObject({
			$type: 'page.atmo.content#image',
			image: { mimeType: 'image/png' }
		});
		expect(JSON.stringify(saved)).not.toContain('blob:');
		expect(pasteFile(d, { type: 'text/plain' }, url, { page: HOME, id: 'x' })).toBeNull();
	});

	it('a dropped file that cannot be read leaves text, never a blob: link', async () => {
		const repo = new FakeRepo(did);
		const d = { ...doc(), tasks: [] };
		for (const link of [
			'bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy',
			'bafkreie44kr65ashqgqus4yrss2i7ecutatyqxrgermsmj45hh3syammay'
		])
			repo.blobs.set(link, { bytes: PNG, mimeType: 'image/png' });
		const url = URL.createObjectURL(new Blob(['not an image']));
		const next = applyCalls(d, [
			pasteFile(d, { type: 'image/png' }, url, { page: HOME, id: 'drop' })!
		]).doc;
		const { result, saved } = await saveDocument(repo.host(), {
			...next,
			site: { ...next.site, cid: null },
			pages: next.pages.map((p) => ({ ...p, cid: null })),
			origin: 'blank'
		});
		expect(result.error).toBeUndefined();
		expect(result.simplified).toHaveLength(1);
		expect(JSON.stringify(saved)).not.toContain('blob:');
	});
});
