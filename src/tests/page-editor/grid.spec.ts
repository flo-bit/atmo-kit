/**
 * E4c: grid layout. The first blocks are Blento's `layout/mirror.test.ts`, unchanged apart from
 * `Item` → `GridItem`; then collisions, which arrangement leads, and `setCell` through the editor.
 */
import { describe, expect, it } from 'vitest';
import type { PageDocument, PageNode } from '../../lib/page/index.js';
import {
	applyCalls,
	applyCommand,
	cellsOf,
	compactItems,
	createPageEditor,
	editedOnOf,
	FakeRepo,
	fixAllCollisions,
	fixCollisions,
	fixGridFor,
	hasOverlaps,
	leadOf,
	mirrorItemSize,
	mirrorLayout,
	sanitizeBounds,
	setPositionOfNewItem,
	shouldMirror,
	withCells,
	type GridItem
} from '../../lib/page/editor/core/index.js';

function makeItem(overrides: Partial<GridItem> & { id: string }): GridItem {
	return { w: 2, h: 2, x: 0, y: 0, mobileW: 4, mobileH: 4, mobileX: 0, mobileY: 0, ...overrides };
}

describe('shouldMirror', () => {
	it('mirrors when editedOn is 0 (never edited) and no layoutMode', () => {
		expect(shouldMirror(0, undefined, false)).toBe(true);
		expect(shouldMirror(0, undefined, true)).toBe(true);
	});

	it('mirrors when only one layout edited and no layoutMode', () => {
		expect(shouldMirror(1, undefined, false)).toBe(true);
		expect(shouldMirror(2, undefined, true)).toBe(true);
	});

	it('does not mirror when both layouts edited and no layoutMode', () => {
		expect(shouldMirror(3, undefined, false)).toBe(false);
		expect(shouldMirror(3, undefined, true)).toBe(false);
	});

	it('desktop-leads: mirrors only when editing desktop', () => {
		expect(shouldMirror(3, 'desktop-leads', false)).toBe(true);
		expect(shouldMirror(3, 'desktop-leads', true)).toBe(false);
	});

	it('mobile-leads: mirrors only when editing mobile', () => {
		expect(shouldMirror(3, 'mobile-leads', true)).toBe(true);
		expect(shouldMirror(3, 'mobile-leads', false)).toBe(false);
	});

	it('independent: never mirrors', () => {
		expect(shouldMirror(0, 'independent', false)).toBe(false);
		expect(shouldMirror(0, 'independent', true)).toBe(false);
	});
});

describe('mirrorItemSize', () => {
	it('desktop → mobile: doubles dimensions', () => {
		const item = makeItem({ id: 'a', w: 3, h: 2 });
		mirrorItemSize(item, false);
		expect(item.mobileW).toBe(6);
		expect(item.mobileH).toBe(4);
	});

	it('desktop → mobile: caps width at COLUMNS (8)', () => {
		const item = makeItem({ id: 'a', w: 6, h: 2 });
		mirrorItemSize(item, false);
		expect(item.mobileW).toBe(8);
		expect(item.mobileH).toBe(4);
	});

	it('mobile → desktop: halves dimensions with snap-even', () => {
		const item = makeItem({ id: 'a', mobileW: 6, mobileH: 4 });
		mirrorItemSize(item, true);
		expect(item.w).toBe(4);
		expect(item.h).toBe(2);
	});

	it('mobile → desktop: exact halves', () => {
		const item = makeItem({ id: 'a', mobileW: 4, mobileH: 4 });
		mirrorItemSize(item, true);
		expect(item.w).toBe(2);
		expect(item.h).toBe(2);
	});

	it('mobile → desktop: minimum width is 2', () => {
		const item = makeItem({ id: 'a', mobileW: 2, mobileH: 2 });
		mirrorItemSize(item, true);
		expect(item.w).toBe(2);
		expect(item.h).toBe(1);
	});

	it('mobile → desktop: the card type’s limits apply', () => {
		const item = makeItem({ id: 'a', mobileW: 8, mobileH: 2, minW: 2, maxW: 2, minH: 3 });
		mirrorItemSize(item, true);
		expect(item.w).toBe(2);
		expect(item.h).toBe(3);
	});
});

describe('mirrorLayout desktop → mobile', () => {
	it('two items that fit side-by-side on mobile stay side-by-side', () => {
		const a = makeItem({ id: 'a', x: 0, y: 0, w: 2, h: 2 });
		const b = makeItem({ id: 'b', x: 2, y: 0, w: 2, h: 2 });
		mirrorLayout([a, b], false);
		expect(a.mobileY).toBe(b.mobileY);
		expect(a.mobileX + a.mobileW).toBeLessThanOrEqual(b.mobileX);
	});

	it('preserves reading order', () => {
		const a = makeItem({ id: 'a', x: 0, y: 0, w: 4, h: 2 });
		const b = makeItem({ id: 'b', x: 4, y: 0, w: 4, h: 2 });
		const c = makeItem({ id: 'c', x: 0, y: 2, w: 4, h: 2 });
		mirrorLayout([a, b, c], false);
		expect(a.mobileY).toBeLessThan(b.mobileY);
		expect(b.mobileY).toBeLessThan(c.mobileY);
	});

	it('does not leave gaps when items fit next to each other', () => {
		const a = makeItem({ id: 'a', x: 0, y: 0, w: 2, h: 2 });
		const b = makeItem({ id: 'b', x: 2, y: 0, w: 2, h: 2 });
		const c = makeItem({ id: 'c', x: 4, y: 0, w: 2, h: 2 });
		mirrorLayout([a, b, c], false);
		expect(a.mobileY).toBe(b.mobileY);
		expect(c.mobileY).toBe(a.mobileY + a.mobileH);
		expect(c.mobileX).toBe(0);
	});

	it('full-width items stack vertically', () => {
		const a = makeItem({ id: 'a', x: 0, y: 0, w: 8, h: 2 });
		const b = makeItem({ id: 'b', x: 0, y: 2, w: 8, h: 2 });
		mirrorLayout([a, b], false);
		expect(a.mobileW).toBe(8);
		expect(b.mobileW).toBe(8);
		expect(a.mobileY).toBe(0);
		expect(b.mobileY).toBe(a.mobileH);
	});
});

describe('mirrorLayout mobile → desktop', () => {
	it('two mobile items that fit side-by-side on desktop stay side-by-side', () => {
		const a = makeItem({ id: 'a', mobileX: 0, mobileY: 0, mobileW: 4, mobileH: 4 });
		const b = makeItem({ id: 'b', mobileX: 4, mobileY: 0, mobileW: 4, mobileH: 4 });
		mirrorLayout([a, b], true);
		expect(a.y).toBe(b.y);
		expect(a.x + a.w).toBeLessThanOrEqual(b.x);
	});

	it('preserves reading order from mobile layout', () => {
		const a = makeItem({ id: 'a', mobileX: 0, mobileY: 0, mobileW: 8, mobileH: 4 });
		const b = makeItem({ id: 'b', mobileX: 0, mobileY: 4, mobileW: 8, mobileH: 4 });
		const c = makeItem({ id: 'c', mobileX: 0, mobileY: 8, mobileW: 8, mobileH: 4 });
		mirrorLayout([a, b, c], true);
		expect(a.y).toBeLessThanOrEqual(b.y);
		expect(b.y).toBeLessThanOrEqual(c.y);
	});
});

describe('collisions', () => {
	it('a moved item pushes the one it lands on down; nothing overlaps after', () => {
		const a = makeItem({ id: 'a', x: 0, y: 0 });
		const b = makeItem({ id: 'b', x: 2, y: 0 });
		const items = [a, b];
		b.x = 0;
		fixCollisions(items, b, false);
		expect(hasOverlaps(items, false)).toBe(false);
		expect(b).toMatchObject({ x: 0 });
	});

	it('clamps an item into the columns', () => {
		const a = makeItem({ id: 'a', x: 7, w: 2 });
		fixCollisions([a], a, false);
		expect(a.x).toBe(6);
		const b = makeItem({ id: 'b', x: 9, w: 2 });
		sanitizeBounds([b], false);
		expect(b.x).toBe(6);
	});

	it('compacts upwards and fixes every overlap', () => {
		const items = [makeItem({ id: 'a', y: 5 }), makeItem({ id: 'b', y: 5 })];
		fixAllCollisions(items, false);
		expect(hasOverlaps(items, false)).toBe(false);
		expect(Math.min(...items.map((item) => item.y))).toBe(0);
		const gap = [makeItem({ id: 'c', y: 4 })];
		compactItems(gap, false);
		expect(gap[0].y).toBe(0);
	});

	it('places a new item in the first free place of both arrangements', () => {
		const items = [
			makeItem({ id: 'a', x: 0, w: 8 }),
			makeItem({ id: 'b', y: 2, mobileY: 4, mobileW: 8 })
		];
		const item = makeItem({ id: 'new' });
		setPositionOfNewItem(item, items);
		expect(hasOverlaps([...items, item], false)).toBe(false);
		expect(hasOverlaps([...items, item], true)).toBe(false);
	});
});

describe('which arrangement leads (Blento arrangements.ts)', () => {
	it('reads it from the layout itself', () => {
		expect(editedOnOf([])).toBe(0);
		const wide = [makeItem({ id: 'a', x: 0 }), makeItem({ id: 'b', x: 2 })];
		mirrorLayout(wide, false);
		expect(editedOnOf(wide)).toBe(1);
		// Symmetric layouts read as wide-led (checked first), as in Blento.
		const symmetric = [makeItem({ id: 'a', mobileX: 0 }), makeItem({ id: 'b', mobileX: 4 })];
		mirrorLayout(symmetric, true);
		expect(editedOnOf(symmetric)).toBe(1);
		const narrow = [makeItem({ id: 'a', mobileW: 2, mobileH: 2 })];
		mirrorLayout(narrow, true);
		expect(editedOnOf(narrow)).toBe(2);
		const both = [makeItem({ id: 'a', x: 6, mobileX: 0 }), makeItem({ id: 'b', x: 0, mobileX: 4 })];
		expect(editedOnOf(both)).toBe(3);
	});
});

const HOME = '3mfx2cccccc2d';
const did = 'did:plc:alice';
const cell = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
function gridDoc(
	children: { id: string; wide: ReturnType<typeof cell>; narrow: ReturnType<typeof cell> }[]
): PageDocument {
	return {
		did,
		origin: 'stored',
		site: {
			cid: 'c',
			value: { $type: 'page.atmo.site', home: `at://${did}/page.atmo.page/${HOME}` }
		},
		pages: [
			{
				rkey: HOME,
				cid: 'p',
				value: {
					$type: 'page.atmo.page',
					site: `at://${did}/page.atmo.site/self`,
					sections: [
						{
							id: 'grid',
							kind: 'container',
							layout: {
								$type: 'page.atmo.layout#grid',
								default: { columns: 8 },
								wide: { columns: 8 },
								rows: 'square'
							},
							children: children.map((child) => ({
								id: child.id,
								kind: 'leaf',
								content: { $type: 'page.atmo.content#text', text: child.id },
								placement: {
									$type: 'page.atmo.placement#gridCell',
									default: child.narrow,
									wide: child.wide
								}
							}))
						} as PageNode
					]
				}
			}
		],
		tasks: [],
		deleted: []
	};
}
const grid = (doc: PageDocument) => doc.pages[0].value.sections![0] as PageNode;

describe('setCell with the grid fixed', () => {
	// Mirrored arrangements: the wide one leads.
	const mirrored = () => {
		const doc = gridDoc([
			{ id: 'a', wide: cell(0, 0, 2, 2), narrow: cell(0, 0, 4, 4) },
			{ id: 'b', wide: cell(2, 0, 2, 2), narrow: cell(4, 0, 4, 4) },
			{ id: 'c', wide: cell(4, 0, 2, 2), narrow: cell(0, 4, 4, 4) }
		]);
		expect(leadOf(grid(doc))).toBe('desktop-leads');
		return doc;
	};

	it('moving onto another cell pushes it away; the narrow arrangement follows; undo restores all', () => {
		const doc = mirrored();
		const before = JSON.stringify(doc);
		const outcome = applyCommand(
			doc,
			'setCell',
			{ page: HOME, node: 'c', arrangement: 'wide', cell: cell(0, 0, 2, 2) },
			{ fixGrid: fixGridFor() }
		);
		if ('error' in outcome) throw new Error(outcome.error.message);
		const items = cellsOf(grid(outcome.doc));
		expect(hasOverlaps(items, false)).toBe(false);
		expect(hasOverlaps(items, true)).toBe(false);
		expect(items.find((item) => item.id === 'c')).toMatchObject({ x: 0, y: 0 });
		// Still mirrored: the wide arrangement leads.
		expect(leadOf(grid(outcome.doc))).toBe('desktop-leads');
		const back = applyCalls(outcome.doc, outcome.inverse);
		expect(JSON.stringify(back.doc)).toBe(before);
	});

	it('independent arrangements: only the edited one changes', () => {
		const doc = gridDoc([
			{ id: 'a', wide: cell(6, 0, 2, 2), narrow: cell(0, 0, 4, 4) },
			{ id: 'b', wide: cell(0, 0, 2, 2), narrow: cell(4, 0, 4, 4) }
		]);
		expect(leadOf(grid(doc))).toBe('independent');
		const narrow = JSON.stringify(
			cellsOf(grid(doc)).map((i) => [i.mobileX, i.mobileY, i.mobileW, i.mobileH])
		);
		const outcome = applyCommand(
			doc,
			'setCell',
			{ page: HOME, node: 'a', arrangement: 'wide', cell: cell(0, 0, 2, 2) },
			{ fixGrid: fixGridFor() }
		);
		if ('error' in outcome) throw new Error(outcome.error.message);
		expect(
			JSON.stringify(
				cellsOf(grid(outcome.doc)).map((i) => [i.mobileX, i.mobileY, i.mobileW, i.mobileH])
			)
		).toBe(narrow);
		expect(hasOverlaps(cellsOf(grid(outcome.doc)), false)).toBe(false);
	});

	it('the editor fixes grids by default; a drag is one undo step', () => {
		const doc = mirrored();
		const editor = createPageEditor(new FakeRepo(did).host(), doc);
		const start = JSON.stringify(editor.get().doc);
		const drag = editor.transaction();
		for (const x of [3, 2, 1, 0]) {
			drag.run('setCell', { page: HOME, node: 'c', arrangement: 'wide', cell: cell(x, 0, 2, 2) });
		}
		drag.commit();
		expect(hasOverlaps(cellsOf(grid(editor.get().doc)), false)).toBe(false);
		editor.undo();
		expect(JSON.stringify(editor.get().doc)).toBe(start);
	});

	it('a grid that is not an editable grid is left as it is', () => {
		const doc = mirrored();
		(grid(doc).layout as Record<string, unknown>).rows = 'auto';
		const outcome = applyCommand(
			doc,
			'setCell',
			{ page: HOME, node: 'c', arrangement: 'wide', cell: cell(0, 0, 2, 2) },
			{ fixGrid: fixGridFor() }
		);
		if ('error' in outcome) throw new Error(outcome.error.message);
		expect(hasOverlaps(cellsOf(grid(outcome.doc)), false)).toBe(true);
	});

	it('withCells keeps unknown placement fields and unchanged nodes', () => {
		const doc = mirrored();
		const node = (grid(doc).children as PageNode[])[0];
		(node.placement as Record<string, unknown>).future = true;
		const items = cellsOf(grid(doc));
		items[0].x = 6;
		const children = withCells(grid(doc), items);
		expect(children[1]).toBe((grid(doc).children as PageNode[])[1]);
		expect(children[0].placement).toMatchObject({ future: true, wide: { x: 6 } });
	});
});
