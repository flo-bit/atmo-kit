/**
 * Review B1: a save whose tasks run, with an edit made while it writes. The edit must land on the
 * saved document (tasks done, images uploaded), so the next save neither redoes a task nor writes
 * a `blob:` link. Three cases from the review: an edit on another page, a cell move on the same
 * page, and a card edit on the same page.
 */
import { describe, expect, it, vi } from 'vitest';
import type { PageDocument, PageNode } from '../../lib/page/index.js';
import { createPageEditor, FakeRepo } from '../../lib/page/editor/core/index.js';

const did = 'did:plc:alice';
const A = '3mfx2cccccc2d';
const B = '3mfx2cccccc3d';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

const grid = (children: PageNode[]) =>
	({
		id: 'grid',
		kind: 'container',
		layout: {
			$type: 'page.atmo.layout#grid',
			default: { columns: 8 },
			wide: { columns: 8 },
			rows: 'square'
		},
		children
	}) as PageNode;
const cell = (y: number) => ({
	$type: 'page.atmo.placement#gridCell',
	default: { x: 0, y, width: 4, height: 4 },
	wide: { x: 0, y, width: 2, height: 2 }
});
const text = (id: string, value: string, y = 4) =>
	({
		id,
		kind: 'leaf',
		content: { $type: 'page.atmo.content#text', text: value },
		placement: cell(y)
	}) as unknown as PageNode;

/** A dropped image file, as `pasteFile` makes it: a link to its `blob:` URL plus an upload task. */
function withDroppedImage(url: string): PageDocument {
	const image = {
		id: 'img',
		kind: 'leaf',
		content: { $type: 'page.atmo.content#link', uri: url },
		presentation: { $type: 'page.atmo.presentation#image' },
		placement: cell(0)
	} as unknown as PageNode;
	const page = (path: string, sections: PageNode[]) => ({
		$type: 'page.atmo.page' as const,
		site: `at://${did}/page.atmo.site/self` as const,
		path,
		sections
	});
	return {
		did,
		origin: 'blank',
		site: {
			cid: null,
			value: { $type: 'page.atmo.site', home: `at://${did}/page.atmo.page/${A}` }
		},
		pages: [
			{ rkey: A, cid: null, value: page('/', [grid([image, text('t', 'Hi')])]) },
			{ rkey: B, cid: null, value: page('/b', [text('u', 'B', 0)]) }
		],
		tasks: [{ kind: 'uploadImage', page: A, node: 'img', field: 'content.image', url }],
		deleted: []
	} as PageDocument;
}

/** An editor whose first `putRecord` waits for `release`, so edits can be made during the save. */
function slowEditor(doc: PageDocument) {
	const repo = new FakeRepo(did);
	const host = repo.host();
	let release!: () => void;
	const gate = new Promise<void>((resolve) => (release = resolve));
	const put = host.repo.putRecord!;
	let first = true;
	host.repo.putRecord = async (opts) => {
		if (first) {
			first = false;
			await gate;
		}
		return put(opts);
	};
	return { repo, editor: createPageEditor(host, doc), release };
}

const nodeOf = (doc: PageDocument, rkey: string, id: string) => {
	const walk = (nodes: PageNode[]): PageNode | undefined => {
		for (const node of nodes) {
			if (node.id === id) return node;
			const found = walk((node.children ?? []) as PageNode[]);
			if (found) return found;
		}
	};
	return walk((doc.pages.find((p) => p.rkey === rkey)!.value.sections ?? []) as PageNode[]);
};

describe('an edit made while a save with tasks writes', () => {
	const run = async (
		during: (editor: ReturnType<typeof slowEditor>['editor']) => void,
		pending = true
	) => {
		const url = URL.createObjectURL(new Blob([PNG], { type: 'image/png' }));
		const { repo, editor, release } = slowEditor(withDroppedImage(url));
		const saving = editor.save();
		await vi.waitFor(() => expect(editor.get().saving).toBe(true));
		during(editor);
		release();
		const first = await saving;
		expect(first.error).toBeUndefined();
		expect(!!first.pending).toBe(pending);
		const doc = editor.get().doc;
		// The task is done and stays done; the node is the uploaded image.
		expect(doc.tasks).toEqual([]);
		expect(nodeOf(doc, A, 'img')!.content).toMatchObject({ $type: 'page.atmo.content#image' });
		expect(JSON.stringify(doc)).not.toContain('blob:');
		const uploads = repo.log.filter((call) => call.startsWith('uploadBlob')).length;
		const second = await editor.save();
		expect(second.error, JSON.stringify(second.error)).toBeUndefined();
		expect(repo.log.filter((call) => call.startsWith('uploadBlob')).length).toBe(uploads);
		expect(editor.get().dirty).toBe(false);
		return { repo, doc: editor.get().doc };
	};

	it('an edit on another page', async () => {
		const { doc } = await run((editor) => {
			editor.run('editCard', { page: B, node: 'u', settings: { text: 'B, edited' } });
		});
		expect(nodeOf(doc, B, 'u')!.content).toMatchObject({ text: 'B, edited' });
	});

	it('a cell move on the same page', async () => {
		const { doc } = await run((editor) => {
			editor.run('setCells', {
				page: A,
				arrangement: 'wide',
				cells: [{ node: 't', cell: { x: 4, y: 0, width: 2, height: 2 } }]
			});
		});
		expect(nodeOf(doc, A, 't')!.placement).toMatchObject({ wide: { x: 4, y: 0 } });
	});

	it('a card edit on the same page', async () => {
		const { doc } = await run((editor) => {
			editor.run('editCard', { page: A, node: 't', settings: { text: 'Edited' } });
		});
		expect(nodeOf(doc, A, 't')!.content).toMatchObject({ text: 'Edited' });
	});

	it('an edit of the uploading node itself is kept on the saved node', async () => {
		const { doc } = await run((editor) => {
			editor.run('setStyle', { page: A, node: 'img', style: { rotation: 3 } });
		});
		expect(nodeOf(doc, A, 'img')).toMatchObject({
			content: { $type: 'page.atmo.content#image' },
			style: { rotation: 3 }
		});
	});

	it('a transaction cancelled during the save is not replayed', async () => {
		const { doc } = await run((editor) => {
			const t = editor.transaction();
			t.run('editCard', { page: A, node: 't', settings: { text: 'Cancelled' } });
			t.cancel();
		}, false);
		expect(nodeOf(doc, A, 't')!.content).toMatchObject({ text: 'Hi' });
	});
});
