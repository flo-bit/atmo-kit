/**
 * E4a: the document, commands, inverses and history. The first block ports Blento's
 * `editor/tree.test.ts` (the card edits of a Bento grid) onto commands; the rest checks that every
 * command's inverse restores the document exactly, and the editor object's history.
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { validateRecord, type PageDocument, type PageNode } from '../../lib/page/index.js';
import {
	applyCalls,
	applyCommand,
	coreCardForNew,
	createPageEditor,
	FakeRepo,
	newCardNode,
	type CommandCall,
	type CommandOutcome
} from '../../lib/page/editor/core/index.js';

type Data = Record<string, unknown>;
const did = 'did:plc:alice';
const HOME = '3mfx2cccccc2d';
const blob = {
	$type: 'blob',
	ref: { $link: 'bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy' },
	mimeType: 'image/png',
	size: 3
};

/** A card node as the editor creates it, at a cell. */
function cardNode(id: string, cardType: string, settings: Data, x = 0): PageNode {
	const made = newCardNode(coreCardForNew(cardType, settings)!, settings, {
		id,
		page: HOME,
		did,
		placement: {
			$type: 'page.atmo.placement#gridCell',
			default: { x: x * 2, y: 0, width: 4, height: 4 },
			wide: { x, y: 0, width: 2, height: 2 }
		} as PageNode['placement']
	});
	if ('error' in made) throw new Error(made.error);
	return made.node;
}

function docWith(children: PageNode[]): PageDocument {
	return {
		did,
		origin: 'stored',
		site: {
			cid: 'bafysite',
			value: { $type: 'page.atmo.site', home: `at://${did}/page.atmo.page/${HOME}` }
		},
		pages: [
			{
				rkey: HOME,
				cid: 'bafypage',
				value: {
					$type: 'page.atmo.page',
					site: `at://${did}/page.atmo.site/self`,
					path: '/',
					sections: [
						{
							id: 'grid',
							kind: 'container',
							preset: 'grid',
							layout: {
								$type: 'page.atmo.layout#grid',
								default: { columns: 8 },
								wide: { columns: 8 },
								rows: 'square'
							},
							children
						} as PageNode
					]
				}
			}
		],
		tasks: [],
		deleted: []
	};
}

const cards = () => [
	cardNode('3text', 'text', { text: 'Hello' }),
	cardNode('3link', 'link', { href: 'https://example.com/', title: 'Example' }, 2),
	cardNode('3image', 'image', { image: blob, alt: 'A' }, 4)
];
const grid = (doc: PageDocument) => doc.pages[0].value.sections![0] as PageNode;
const child = (doc: PageDocument, id: string) =>
	(grid(doc).children as PageNode[]).find((node) => node.id === id)! as PageNode & Data;
const valid = (doc: PageDocument) =>
	[doc.site.value, ...doc.pages.map((p) => p.value)].flatMap((value) => validateRecord(value));
const ok = (outcome: CommandOutcome) => {
	if ('error' in outcome) throw new Error(outcome.error.message);
	return outcome;
};
/** Runs a command, checks its inverse gives back exactly the document it started from. */
function roundTrip(doc: PageDocument, name: CommandCall['name'], args: unknown) {
	const before = JSON.stringify(doc);
	const outcome = ok(applyCommand(doc, name, args as never));
	expect(JSON.stringify(doc)).toBe(before);
	const back = applyCalls(outcome.doc, outcome.inverse);
	expect(back.failed).toBeUndefined();
	expect(JSON.stringify(back.doc)).toBe(before);
	return outcome;
}

describe('card edits on a grid (Blento tree.test.ts, as commands)', () => {
	it('writes a moved and resized card into its cell only', () => {
		const doc = docWith(cards());
		const content = JSON.stringify(child(doc, '3text').content);
		const others = JSON.stringify([child(doc, '3link'), child(doc, '3image')]);
		const moved = roundTrip(doc, 'setCells', {
			page: HOME,
			arrangement: 'wide',
			cells: [{ node: '3text', cell: { x: 0, y: 2, width: 4, height: 2 } }]
		});
		const next = ok(
			applyCommand(moved.doc, 'setCells', {
				page: HOME,
				arrangement: 'default',
				cells: [{ node: '3text', cell: { x: 0, y: 8, width: 8, height: 4 } }]
			})
		).doc;
		expect(child(next, '3text').placement).toEqual({
			$type: 'page.atmo.placement#gridCell',
			default: { x: 0, y: 8, width: 8, height: 4 },
			wide: { x: 0, y: 2, width: 4, height: 2 }
		});
		expect(JSON.stringify(child(next, '3text').content)).toBe(content);
		expect(JSON.stringify([child(next, '3link'), child(next, '3image')])).toBe(others);
		expect(valid(next)).toEqual([]);
	});

	it('writes card settings into node fields, and the look through setStyle', () => {
		let doc = docWith(cards());
		doc = roundTrip(doc, 'editCard', {
			page: HOME,
			node: '3text',
			settings: { text: 'Changed **text**', textAlign: 'center' }
		}).doc;
		doc = roundTrip(doc, 'setStyle', {
			page: HOME,
			node: '3text',
			style: { surface: 'accent' }
		}).doc;
		doc = roundTrip(doc, 'setStyle', {
			page: HOME,
			node: '3link',
			style: {},
			label: 'Read this'
		}).doc;
		doc = roundTrip(doc, 'editCard', {
			page: HOME,
			node: '3link',
			settings: { href: 'https://example.org/new', title: 'Example' }
		}).doc;
		doc = roundTrip(doc, 'setStyle', {
			page: HOME,
			node: '3image',
			style: {
				surface: 'accent',
				color: { $type: 'page.atmo.theme#color', name: 'rose', r: 255, g: 32, b: 86 }
			}
		}).doc;
		doc = roundTrip(doc, 'editCard', {
			page: HOME,
			node: '3image',
			settings: { image: blob, alt: 'A photo' }
		}).doc;
		expect(child(doc, '3text').content).toMatchObject({ text: 'Changed **text**' });
		expect(child(doc, '3text').style).toEqual({ align: 'center', surface: 'accent' });
		expect(child(doc, '3link').label).toBe('Read this');
		expect(child(doc, '3link').content).toMatchObject({ uri: 'https://example.org/new' });
		expect(child(doc, '3image').content).toMatchObject({ alt: 'A photo', image: blob });
		expect(child(doc, '3image').style).toMatchObject({
			surface: 'accent',
			color: { name: 'rose' }
		});
		expect(valid(doc)).toEqual([]);
		// Back to no colour of its own.
		doc = ok(
			applyCommand(doc, 'setStyle', { page: HOME, node: '3text', style: { surface: null } })
		).doc;
		expect(child(doc, '3text').style).toEqual({ align: 'center' });
	});

	it('setStyle changes the look keys only; text style is the card type’s', () => {
		const doc = docWith([cardNode('3text', 'text', { text: 'x', textAlign: 'center' })]);
		const next = ok(
			applyCommand(doc, 'setStyle', {
				page: HOME,
				node: '3text',
				// A caller that passes a text-style key anyway: ignored.
				style: { rotation: 5, align: 'end' } as never
			})
		).doc;
		expect(child(next, '3text').style).toEqual({ align: 'center', rotation: 5 });
	});

	it('adds and removes cards, with their tasks; undo brings the tasks back', () => {
		const doc = docWith(cards());
		const settings = {
			href: 'https://example.net/',
			title: 'Net',
			image: 'https://example.net/preview.png'
		};
		const made = newCardNode(coreCardForNew('link', settings)!, settings, {
			id: '3new',
			page: HOME,
			did
		});
		if ('error' in made) throw new Error(made.error);
		const added = roundTrip(doc, 'insertNode', {
			page: HOME,
			parent: 'grid',
			node: made.node,
			tasks: made.tasks
		});
		expect(child(added.doc, '3new').content).toMatchObject({ uri: 'https://example.net/' });
		expect(added.doc.tasks).toEqual([
			{
				kind: 'uploadImage',
				page: HOME,
				node: '3new',
				field: 'content.image',
				url: 'https://example.net/preview.png'
			}
		]);
		const removed = roundTrip(added.doc, 'removeNode', { page: HOME, node: '3new' });
		expect((grid(removed.doc).children as PageNode[]).map((n) => n.id)).toEqual([
			'3text',
			'3link',
			'3image'
		]);
		expect(removed.doc.tasks).toEqual([]);
		expect(valid(removed.doc)).toEqual([]);
	});

	it('moves a card to another grid: the same node and its tasks go along', () => {
		let doc = docWith([...cards()]);
		const settings = { href: 'https://example.net/', image: 'https://example.net/a.png' };
		const made = newCardNode(coreCardForNew('link', settings)!, settings, {
			id: '3pic',
			page: HOME,
			did
		});
		if ('error' in made) throw new Error(made.error);
		doc = ok(
			applyCommand(doc, 'insertNode', {
				page: HOME,
				parent: 'grid',
				node: made.node,
				tasks: made.tasks
			})
		).doc;
		doc = ok(applyCommand(doc, 'addSection', { page: HOME, preset: 'grid', id: 'grid-2' })).doc;
		const tasks = JSON.stringify(doc.tasks);
		const node = JSON.stringify(child(doc, '3pic'));
		const moved = roundTrip(doc, 'moveNode', {
			page: HOME,
			node: '3pic',
			parent: 'grid-2',
			index: 0
		});
		const second = moved.doc.pages[0].value.sections![1] as PageNode;
		expect((grid(moved.doc).children as PageNode[]).map((n) => n.id)).toEqual([
			'3text',
			'3link',
			'3image'
		]);
		expect(JSON.stringify(second.children)).toBe(`[${node}]`);
		expect(JSON.stringify(moved.doc.tasks)).toBe(tasks);
	});

	it('settings that cannot be stored yet are refused and change nothing', () => {
		const doc = docWith(cards());
		const outcome = applyCommand(doc, 'editCard', {
			page: HOME,
			node: '3image',
			settings: { image: { objectUrl: 'blob:local' } }
		});
		expect(outcome).toEqual({
			error: { code: 'invalid', message: 'the image is uploaded when the page is saved' }
		});
	});

	it('never puts an unsafe link into a node', () => {
		const doc = docWith(cards());
		const next = ok(
			applyCommand(doc, 'editCard', {
				page: HOME,
				node: '3link',
				settings: { href: 'javascript:alert(1)', title: 'x' }
			})
		).doc;
		expect(JSON.stringify(next)).not.toContain('javascript:');
		expect(child(next, '3link').content).toMatchObject({ $type: 'page.atmo.content#text' });
	});

	it('unknown nodes are cell-level: moved and removed, never edited, written back unchanged', () => {
		const foreign = {
			id: 'foreign',
			kind: 'leaf',
			content: { $type: 'com.example.widget', anything: { goes: [1, 2] } },
			futureField: 'kept',
			placement: {
				$type: 'page.atmo.placement#gridCell',
				default: { x: 0, y: 20, width: 4, height: 4 },
				wide: { x: 0, y: 10, width: 2, height: 2 },
				futureCell: true
			}
		} as unknown as PageNode;
		const doc = docWith([...cards(), foreign]);
		expect(
			applyCommand(doc, 'editCard', { page: HOME, node: 'foreign', settings: { text: 'x' } })
		).toEqual({
			error: { code: 'forbidden', message: 'This card is moved and removed only.' }
		});
		const edited = ok(
			applyCommand(doc, 'editCard', { page: HOME, node: '3text', settings: { text: 'Edited' } })
		).doc;
		expect(child(edited, 'foreign')).toBe(child(doc, 'foreign'));
		const moved = ok(
			applyCommand(edited, 'setCells', {
				page: HOME,
				arrangement: 'wide',
				cells: [{ node: 'foreign', cell: { x: 0, y: 12, width: 2, height: 2 } }]
			})
		).doc;
		expect(child(moved, 'foreign')).toMatchObject({
			content: foreign.content,
			futureField: 'kept',
			placement: { futureCell: true, wide: { x: 0, y: 12, width: 2, height: 2 } }
		});
		roundTrip(moved, 'removeNode', { page: HOME, node: 'foreign' });
	});

	it('writes an edit as a difference: what the card does not know stays in the node', () => {
		const doc = docWith([
			cardNode('3image', 'image', { image: blob, alt: 'A', aspectRatio: { width: 4, height: 3 } }),
			cardNode(
				'3link',
				'link',
				{ href: 'https://example.com/', title: 'Example', description: 'About', image: blob },
				2
			),
			cardNode('3text', 'text', { text: 'Left', textAlign: 'left' }, 4)
		]);
		Object.assign(child(doc, '3image').content as object, { credit: 'Someone', focus: { x: 1 } });
		Object.assign(child(doc, '3link').content as object, { rel: 'me' });
		child(doc, '3link').presentation = {
			$type: 'page.atmo.presentation#image',
			fit: 'contain'
		} as never;
		child(doc, '3text').futureField = { kept: true };

		let next = roundTrip(doc, 'editCard', {
			page: HOME,
			node: '3image',
			settings: { image: blob, alt: 'A better description', href: '' }
		}).doc;
		next = ok(
			applyCommand(next, 'editCard', {
				page: HOME,
				node: '3link',
				settings: {
					href: 'https://example.com/',
					title: 'A new title',
					description: 'About',
					image: { image: blob },
					showBackgroundImage: true
				}
			})
		).doc;
		next = ok(
			applyCommand(next, 'editCard', {
				page: HOME,
				node: '3text',
				settings: { text: 'Still left', textAlign: 'left' }
			})
		).doc;
		expect(child(next, '3image').content).toEqual({
			$type: 'page.atmo.content#image',
			image: blob,
			alt: 'A better description',
			aspectRatio: { width: 4, height: 3 },
			credit: 'Someone',
			focus: { x: 1 }
		});
		expect(child(next, '3link').content).toMatchObject({
			title: 'A new title',
			description: 'About',
			rel: 'me'
		});
		expect(child(next, '3text')).toMatchObject({
			content: { text: 'Still left' },
			style: { align: 'start' },
			futureField: { kept: true }
		});
	});

	it('edits a node whose keys are in a repository’s order, and leaves the others alone', () => {
		const sorted = (value: unknown): unknown =>
			Array.isArray(value)
				? value.map(sorted)
				: value && typeof value === 'object'
					? Object.fromEntries(
							Object.keys(value)
								.sort()
								.map((key) => [key, sorted((value as Data)[key])])
						)
					: value;
		const doc = docWith(cards());
		doc.pages[0].value = sorted(doc.pages[0].value) as never;
		const before = JSON.stringify(doc.pages[0].value);
		// Its own settings again: nothing changes.
		const same = ok(
			applyCommand(doc, 'editCard', { page: HOME, node: '3text', settings: { text: 'Hello' } })
		);
		expect(same.doc).toBe(doc);
		expect(same.inverse).toEqual([]);
		const next = ok(
			applyCommand(doc, 'editCard', { page: HOME, node: '3text', settings: { text: 'Edited' } })
		).doc;
		expect(child(next, '3text').content).toMatchObject({ text: 'Edited' });
		expect(JSON.stringify([child(next, '3link'), child(next, '3image')])).toBe(
			JSON.stringify([
				(JSON.parse(before).sections[0].children as PageNode[])[1],
				(JSON.parse(before).sections[0].children as PageNode[])[2]
			])
		);
	});
});

describe('every command’s inverse', () => {
	const base = () => {
		const doc = docWith(cards());
		doc.pages.push({
			rkey: '3mfx2cccccc3d',
			cid: 'bafymore',
			value: {
				$type: 'page.atmo.page',
				site: `at://${did}/page.atmo.site/self`,
				path: '/more',
				sections: []
			}
		});
		doc.tasks.push({
			kind: 'uploadImage',
			page: '3mfx2cccccc3d',
			node: 'x',
			field: 'content.image',
			url: 'https://a/b.png'
		});
		return doc;
	};

	it.each<[string, CommandCall['name'], unknown]>([
		[
			'insertNode at an index',
			'insertNode',
			{
				page: HOME,
				parent: 'grid',
				index: 1,
				node: { id: 'new', kind: 'leaf', content: { $type: 'page.atmo.content#text', text: 'x' } }
			}
		],
		[
			'insertNode as a section',
			'insertNode',
			{
				page: HOME,
				node: { id: 'top', kind: 'leaf', content: { $type: 'page.atmo.content#text', text: 'x' } }
			}
		],
		['removeNode', 'removeNode', { page: HOME, node: '3link' }],
		['removeNode of a section', 'removeNode', { page: HOME, node: 'grid' }],
		[
			'moveNode within a parent',
			'moveNode',
			{ page: HOME, node: '3image', parent: 'grid', index: 0 }
		],
		[
			'moveNode to another page',
			'moveNode',
			{ page: HOME, node: '3link', toPage: '3mfx2cccccc3d', index: 0 }
		],
		[
			'setCell',
			'setCell',
			{ page: HOME, node: '3text', arrangement: 'wide', cell: { x: 6, y: 1, width: 2, height: 2 } }
		],
		[
			'setCells removing a cell',
			'setCells',
			{ page: HOME, arrangement: 'wide', cells: [{ node: '3text', cell: null }] }
		],
		[
			'setStyle with a label',
			'setStyle',
			{ page: HOME, node: '3text', style: { rotation: -3, width: 'narrow' }, label: 'Hi' }
		],
		[
			'replaceNode',
			'replaceNode',
			{
				page: HOME,
				node: {
					id: '3text',
					kind: 'leaf',
					content: { $type: 'page.atmo.content#text', text: 'other' }
				}
			}
		],
		['addSection', 'addSection', { page: HOME, preset: 'links', id: 'links', index: 0 }],
		['moveSection', 'moveSection', { page: HOME, section: 'grid', index: 0 }],
		[
			'addPage',
			'addPage',
			{
				rkey: '3mfx2cccccc4d',
				page: {
					$type: 'page.atmo.page',
					site: `at://${did}/page.atmo.site/self`,
					path: '/x',
					sections: []
				},
				index: 1
			}
		],
		['removePage (stored, with tasks)', 'removePage', { rkey: '3mfx2cccccc3d' }],
		['setPage', 'setPage', { rkey: '3mfx2cccccc3d', patch: { title: 'More', path: null } }],
		['setHome', 'setHome', { rkey: '3mfx2cccccc3d' }],
		[
			'setNavigation',
			'setNavigation',
			{ navigation: [{ label: 'More', uri: `at://${did}/page.atmo.page/3mfx2cccccc3d` }] }
		],
		['setTheme on the site', 'setTheme', { theme: { preset: 'mono-1' } }],
		['setTheme on a page', 'setTheme', { page: HOME, theme: { preset: 'mono-1' } }],
		['setSite', 'setSite', { patch: { name: 'Alice', description: 'Hi' } }]
	])('%s', (_name, name, args) => {
		roundTrip(base(), name, args);
	});

	it('removePage puts a stored page into deleted; restorePage takes it out with its CID', () => {
		const doc = base();
		const removed = ok(applyCommand(doc, 'removePage', { rkey: '3mfx2cccccc3d' }));
		expect(removed.doc.deleted).toEqual([{ rkey: '3mfx2cccccc3d', cid: 'bafymore' }]);
		expect(removed.doc.tasks).toEqual([]);
		const back = applyCalls(removed.doc, removed.inverse).doc;
		expect(back.deleted).toEqual([]);
		expect(back.pages[1].cid).toBe('bafymore');
		expect(back.tasks).toHaveLength(1);
	});

	it('refuses a duplicate id, a missing node, the home page and a node into itself', () => {
		const doc = base();
		expect(
			applyCommand(doc, 'insertNode', {
				page: HOME,
				node: { id: '3text', kind: 'leaf' } as PageNode
			})
		).toMatchObject({ error: { code: 'invalid' } });
		expect(applyCommand(doc, 'removeNode', { page: HOME, node: 'nope' })).toMatchObject({
			error: { code: 'missing' }
		});
		expect(applyCommand(doc, 'removePage', { rkey: HOME })).toMatchObject({
			error: { code: 'invalid' }
		});
		expect(
			applyCommand(doc, 'moveNode', { page: HOME, node: 'grid', parent: '3text', index: 0 })
		).toMatchObject({ error: { code: 'invalid' } });
	});

	it('shares what it did not touch', () => {
		const doc = base();
		const next = ok(
			applyCommand(doc, 'setPage', { rkey: '3mfx2cccccc3d', patch: { title: 'x' } })
		).doc;
		expect(next.pages[0]).toBe(doc.pages[0]);
		expect(next.site).toBe(doc.site);
		const edited = ok(
			applyCommand(doc, 'editCard', { page: HOME, node: '3text', settings: { text: 'x' } })
		).doc;
		expect(child(edited, '3link')).toBe(child(doc, '3link'));
		expect(edited.pages[1]).toBe(doc.pages[1]);
	});
});

describe('the editor object', () => {
	const make = (doc = docWith(cards()), now = { t: 0 }) => {
		const repo = new FakeRepo(did);
		const editor = createPageEditor(repo.host(), doc, { now: () => now.t });
		return { editor, repo, now };
	};

	it('runs commands, notifies with a new frozen snapshot, and undoes and redoes them', () => {
		const { editor } = make();
		const seen: unknown[] = [];
		editor.subscribe((snapshot) => seen.push(snapshot));
		const start = editor.get();
		expect(start.dirty).toBe(false);
		editor.run('editCard', { page: HOME, node: '3text', settings: { text: 'One' } });
		const after = editor.get();
		expect(after).not.toBe(start);
		expect(Object.isFrozen(after)).toBe(true);
		expect(after.dirty).toBe(true);
		expect(after.canUndo).toBe(true);
		expect(seen.length).toBeGreaterThan(0);
		editor.undo();
		expect(JSON.stringify(editor.get().doc)).toBe(JSON.stringify(start.doc));
		expect(editor.get().dirty).toBe(false);
		expect(editor.get().canRedo).toBe(true);
		editor.redo();
		expect(child(editor.get().doc, '3text').content).toMatchObject({ text: 'One' });
	});

	it('a failed command changes nothing and adds no history', () => {
		const { editor } = make();
		const before = editor.get();
		expect(editor.run('removeNode', { page: HOME, node: 'nope' })).toMatchObject({
			error: { code: 'missing' }
		});
		expect(editor.get().canUndo).toBe(false);
		expect(editor.get().doc).toBe(before.doc);
	});

	it('a transaction is one history entry; cancel rolls it back without one', () => {
		const { editor } = make();
		const start = JSON.stringify(editor.get().doc);
		const drag = editor.transaction();
		for (const y of [1, 2, 3]) {
			drag.run('setCells', {
				page: HOME,
				arrangement: 'wide',
				cells: [{ node: '3text', cell: { x: 0, y, width: 2, height: 2 } }]
			});
		}
		drag.commit();
		editor.undo();
		expect(JSON.stringify(editor.get().doc)).toBe(start);
		expect(editor.get().canUndo).toBe(false);

		const cancelled = editor.transaction();
		cancelled.run('removeNode', { page: HOME, node: '3link' });
		cancelled.cancel();
		expect(JSON.stringify(editor.get().doc)).toBe(start);
		expect(editor.get().canUndo).toBe(false);
	});

	it('typing coalesces by key within the window, not across it', () => {
		const { editor, now } = make();
		const type = (text: string) => {
			const t = editor.transaction({ key: 'text:3text' });
			t.run('editCard', { page: HOME, node: '3text', settings: { text } });
			t.commit();
		};
		type('H');
		now.t = 500;
		type('He');
		now.t = 900;
		type('Hel');
		now.t = 5000;
		type('Hell');
		editor.undo();
		expect(child(editor.get().doc, '3text').content).toMatchObject({ text: 'Hel' });
		editor.undo();
		expect(child(editor.get().doc, '3text').content).toMatchObject({ text: 'Hello' });
		expect(editor.get().canUndo).toBe(false);
	});

	it('undo restores a removed card with its pending tasks', () => {
		const settings = { href: 'https://example.net/', image: 'https://example.net/a.png' };
		const made = newCardNode(coreCardForNew('link', settings)!, settings, {
			id: '3pic',
			page: HOME,
			did
		});
		if ('error' in made) throw new Error(made.error);
		const { editor } = make();
		editor.run('insertNode', { page: HOME, parent: 'grid', node: made.node, tasks: made.tasks });
		editor.run('removeNode', { page: HOME, node: '3pic' });
		expect(editor.get().doc.tasks).toEqual([]);
		editor.undo();
		expect(editor.get().doc.tasks).toEqual(made.tasks);
	});

	it('selection follows removals and comes back with undo', () => {
		const { editor } = make();
		editor.select({ page: HOME, nodes: ['3text', '3link'], focus: { node: '3link' } });
		editor.run('removeNode', { page: HOME, node: '3link' });
		expect(editor.get().selection).toEqual({ page: HOME, nodes: ['3text'] });
		editor.undo();
		expect(editor.get().selection).toEqual({
			page: HOME,
			nodes: ['3text', '3link'],
			focus: { node: '3link' }
		});
	});

	it('undo and redo are off while a save writes; edits made meanwhile stay unsaved', async () => {
		const doc = docWith(cards());
		const repo = new FakeRepo(did);
		repo.blobs.set(blob.ref.$link, { bytes: new Uint8Array([1, 2, 3]), mimeType: 'image/png' });
		const host = repo.host();
		let release!: () => void;
		const gate = new Promise<void>((resolve) => (release = resolve));
		const put = host.repo.putRecord!;
		host.repo.putRecord = async (opts) => {
			await gate;
			return put(opts);
		};
		const editor = createPageEditor(host, {
			...doc,
			origin: 'blank',
			site: { ...doc.site, cid: null },
			pages: doc.pages.map((p) => ({ ...p, cid: null }))
		});
		await editor.refreshWritable();
		editor.run('editCard', { page: HOME, node: '3text', settings: { text: 'Saved' } });
		const saving = editor.save();
		await vi.waitFor(() => expect(editor.get().saving).toBe(true));
		expect(editor.get().canUndo).toBe(false);
		editor.undo();
		expect(child(editor.get().doc, '3text').content).toMatchObject({ text: 'Saved' });
		editor.run('editCard', {
			page: HOME,
			node: '3text',
			settings: { text: 'Typed during the save' }
		});
		release();
		const result = await saving;
		expect(result.error, JSON.stringify(result.error)).toBeUndefined();
		expect(result.pending).toBe(true);
		const snapshot = editor.get();
		expect(snapshot.saving).toBe(false);
		expect(snapshot.dirty).toBe(true);
		expect(child(snapshot.doc, '3text').content).toMatchObject({ text: 'Typed during the save' });
		expect(snapshot.doc.pages[0].cid).toBe(repo.records.get(`page.atmo.page/${HOME}`)!.cid);
		expect(JSON.stringify(repo.get('page.atmo.page', HOME))).toContain('Saved');
		// The next save writes the rest, swapping on the CID of the first.
		const second = await editor.save();
		expect(second.error).toBeUndefined();
		expect(editor.get().dirty).toBe(false);
		expect(JSON.stringify(repo.get('page.atmo.page', HOME))).toContain('Typed during the save');
	});

	it('writable reflects the host’s gates', async () => {
		const repo = new FakeRepo(did);
		const editor = createPageEditor(repo.host({ canWrite: () => false }), docWith(cards()));
		await vi.waitFor(() => expect(editor.get().writable).toBe(false));
		const other = createPageEditor(repo.host(), docWith(cards()));
		expect(await other.refreshWritable()).toBe(true);
		expect(other.get().writable).toBe(true);
	});
});

describe('fixtures', () => {
	const require = createRequire(import.meta.url);
	for (const name of ['bento', 'linktree', 'sections', 'multipage']) {
		it(`${name}: opened and committed without edits is byte-identical; nothing is written`, async () => {
			const bundle = JSON.parse(
				readFileSync(require.resolve(`../../lib/page/fixtures/${name}/bundle.json`), 'utf8')
			) as { did: string; records: { uri: string; value: Data }[] };
			const repo = new FakeRepo(bundle.did);
			const cids = new Map<string, string>();
			for (const { uri, value } of bundle.records) {
				const [, , , collection, rkey] = uri.split('/');
				cids.set(uri, repo.seed(collection, rkey, value));
			}
			const site = bundle.records.find((record) => record.uri.endsWith('/page.atmo.site/self'))!;
			const doc: PageDocument = {
				did: bundle.did,
				origin: 'stored',
				site: { cid: cids.get(site.uri)!, value: structuredClone(site.value) as never },
				pages: bundle.records
					.filter((record) => record.uri.includes('/page.atmo.page/'))
					.map((record) => ({
						rkey: record.uri.split('/').pop()!,
						cid: cids.get(record.uri)!,
						value: structuredClone(record.value) as never
					})),
				tasks: [],
				deleted: []
			};
			const before = JSON.stringify(doc);
			const editor = createPageEditor(repo.host(), doc);
			// Every card edited with its own settings, every section's look set to what it is.
			const transaction = editor.transaction();
			for (const page of doc.pages) {
				const visit = (nodes: PageNode[]) => {
					for (const node of nodes) {
						const type = editor.context.cards!.match(node);
						if (type && type.level === 'content') {
							transaction.run('editCard', {
								page: page.rkey,
								node: node.id,
								settings: type.read(node)
							});
						}
						transaction.run('setStyle', { page: page.rkey, node: node.id, style: {} });
						if (Array.isArray(node.children)) visit(node.children as PageNode[]);
					}
				};
				visit((page.value.sections ?? []) as PageNode[]);
			}
			transaction.commit();
			expect(JSON.stringify(editor.get().doc)).toBe(before);
			expect(editor.get().dirty).toBe(false);
			const result = await editor.save();
			expect(result).toEqual({ written: [], deleted: [], simplified: [] });
			expect(repo.log.filter((call) => call.startsWith('putRecord'))).toEqual([]);
		});
	}
});
