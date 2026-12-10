/**
 * Grid layout (spec §4.1, E4c): Blento's grid algorithms (`lib/layout/algorithms.ts`,
 * `mirror.ts`, `atmo/editor/arrangements.ts`) over page.atmo grid nodes, as pure functions.
 *
 * A grid's children carry a `placement#gridCell` with two arrangements: `default` (narrow) and
 * `wide`. The algorithms work on a plain list of cells (`GridItem`), the same shape Blento's
 * `Item` has (`x/y/w/h` wide, `mobileX/…` narrow), and give back new cells. `fixGridFor` plugs
 * them into `setCell` (`createPageEditor({ fixGrid })`).
 *
 * The collision resolution itself is react-grid-layout's (`vendor/grid-layout.js`), as in Blento.
 */
import type { GridCell, PageNode } from '../../types/records.js';
import { childrenOf } from './doc.js';
import {
	collides,
	correctBounds,
	getFirstCollision,
	moveElement,
	verticalCompactor,
	type LayoutItem
} from './vendor/grid-layout.js';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});

/** Columns of the editor's grid in both arrangements (Blento's Bento grid). */
export const GRID_COLUMNS = 8;

/** One cell of a grid in both arrangements: `x/y/w/h` wide, `mobile*` narrow (Blento's `Item`). */
export interface GridItem {
	id: string;
	x: number;
	y: number;
	w: number;
	h: number;
	mobileX: number;
	mobileY: number;
	mobileW: number;
	mobileH: number;
	/** Size limits in wide units (a card type's `size.wide`). */
	minW?: number;
	maxW?: number;
	minH?: number;
	maxH?: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

// ---------------------------------------------------------------------------------------------
// Nodes ↔ items

/** A grid whose children the editor arranges: a grid layout with square rows and 8/8 columns. */
export function isEditableGrid(node: PageNode): boolean {
	const layout = obj(node.layout);
	return (
		layout.$type === 'page.atmo.layout#grid' &&
		!node.generatedChildren &&
		layout.rows === 'square' &&
		obj(layout.default).columns === GRID_COLUMNS &&
		obj(layout.wide ?? layout.default).columns === GRID_COLUMNS
	);
}

const int = (value: unknown, fallback: number) =>
	typeof value === 'number' && Number.isInteger(value) ? value : fallback;

/** A child's cells as an item (a missing `wide` reads as `default`, as renderers do). */
export function itemOf(node: PageNode): GridItem {
	const placement = obj(node.placement);
	const narrow = obj(placement.default);
	const wide = obj(placement.wide ?? placement.default);
	return {
		id: node.id,
		x: int(wide.x, 0),
		y: int(wide.y, 0),
		w: int(wide.width, 2),
		h: int(wide.height, 2),
		mobileX: int(narrow.x, 0),
		mobileY: int(narrow.y, 0),
		mobileW: int(narrow.width, 4),
		mobileH: int(narrow.height, 4)
	};
}

export const cellsOf = (grid: PageNode): GridItem[] => childrenOf(grid).map(itemOf);

/** The cell of an item in one arrangement. */
export function cellOf(item: GridItem, arrangement: 'default' | 'wide'): GridCell {
	return arrangement === 'wide'
		? { x: item.x, y: item.y, width: item.w, height: item.h }
		: { x: item.mobileX, y: item.mobileY, width: item.mobileW, height: item.mobileH };
}

/** Sets an item's cell in one arrangement, in place. */
export function setItemCell(item: GridItem, arrangement: 'default' | 'wide', cell: GridCell) {
	if (arrangement === 'wide')
		Object.assign(item, { x: cell.x, y: cell.y, w: cell.width, h: cell.height });
	else
		Object.assign(item, {
			mobileX: cell.x,
			mobileY: cell.y,
			mobileW: cell.width,
			mobileH: cell.height
		});
}

/** The children with these items' cells written into their placements (both arrangements). */
export function withCells(grid: PageNode, items: readonly GridItem[]): PageNode[] {
	const byId = new Map(items.map((item) => [item.id, item]));
	return childrenOf(grid).map((node) => {
		const item = byId.get(node.id);
		if (!item) return node;
		const placement = obj(node.placement);
		const narrow = cellOf(item, 'default');
		const wide = cellOf(item, 'wide');
		const same = (a: unknown, b: GridCell) => {
			const c = obj(a);
			return c.x === b.x && c.y === b.y && c.width === b.width && c.height === b.height;
		};
		if (same(placement.default, narrow) && same(placement.wide ?? placement.default, wide)) {
			return node;
		}
		return {
			...node,
			placement: {
				...placement,
				$type: 'page.atmo.placement#gridCell',
				default: { ...obj(placement.default), ...narrow },
				wide: { ...obj(placement.wide), ...wide }
			}
		} as PageNode;
	});
}

// ---------------------------------------------------------------------------------------------
// Algorithms (Blento's `layout/algorithms.ts`)

function toLayoutItem(item: GridItem, mobile: boolean): LayoutItem {
	return mobile
		? { x: item.mobileX, y: item.mobileY, w: item.mobileW, h: item.mobileH, i: item.id }
		: { x: item.x, y: item.y, w: item.w, h: item.h, i: item.id };
}

const toLayout = (items: readonly GridItem[], mobile: boolean) =>
	items.map((item) => toLayoutItem(item, mobile));

function applyLayout(items: GridItem[], layout: readonly LayoutItem[], mobile: boolean): void {
	const byId = new Map(items.map((item) => [item.id, item]));
	for (const entry of layout) {
		const item = byId.get(entry.i);
		if (!item) continue;
		if (mobile) {
			item.mobileX = entry.x;
			item.mobileY = entry.y;
		} else {
			item.x = entry.x;
			item.y = entry.y;
		}
	}
}

export function overlaps(a: GridItem, b: GridItem, mobile: boolean): boolean {
	if (a === b) return false;
	return collides(toLayoutItem(a, mobile), toLayoutItem(b, mobile));
}

/** True if any two items overlap in the given arrangement. */
export function hasOverlaps(items: readonly GridItem[], mobile: boolean): boolean {
	for (let i = 0; i < items.length; i++) {
		for (let j = i + 1; j < items.length; j++) {
			if (overlaps(items[i], items[j], mobile)) return true;
		}
	}
	return false;
}

/**
 * Moves `item` (one of `items`) to where it is now, pushing the others out of its way, then
 * compacts upwards unless `skipCompact`. `originalPos`: where the item was before a drag, so the
 * push direction is right. In place.
 */
export function fixCollisions(
	items: GridItem[],
	item: GridItem,
	mobile = false,
	skipCompact = false,
	originalPos?: { x: number; y: number }
): void {
	if (mobile) item.mobileX = clamp(item.mobileX, 0, GRID_COLUMNS - item.mobileW);
	else item.x = clamp(item.x, 0, GRID_COLUMNS - item.w);
	const targetX = mobile ? item.mobileX : item.x;
	const targetY = mobile ? item.mobileY : item.y;
	let layout = toLayout(items, mobile);
	const moved = layout.find((entry) => entry.i === item.id);
	if (!moved) return;
	if (originalPos) {
		moved.x = originalPos.x;
		moved.y = originalPos.y;
	}
	layout = moveElement(layout, moved, targetX, targetY, true, false, 'vertical', GRID_COLUMNS);
	if (!skipCompact) layout = verticalCompactor.compact(layout, GRID_COLUMNS);
	applyLayout(items, layout, mobile);
}

/** Brings every item inside the columns, then compacts. In place. */
export function fixAllCollisions(items: GridItem[], mobile: boolean): void {
	let layout = toLayout(items, mobile);
	correctBounds(layout, { cols: GRID_COLUMNS });
	layout = verticalCompactor.compact(layout, GRID_COLUMNS);
	applyLayout(items, layout, mobile);
}

/** Only fixes items outside the columns; never moves a valid layout. In place. */
export function sanitizeBounds(items: GridItem[], mobile: boolean): void {
	const layout = toLayout(items, mobile);
	correctBounds(layout, { cols: GRID_COLUMNS });
	applyLayout(items, layout, mobile);
}

/** Moves every item up as far as it goes. In place. */
export function compactItems(items: GridItem[], mobile: boolean): void {
	applyLayout(items, verticalCompactor.compact(toLayout(items, mobile), GRID_COLUMNS), mobile);
}

/** The first free place for `item` in one arrangement, row by row from the top. In place. */
export function findValidPosition(
	item: GridItem,
	items: readonly GridItem[],
	mobile: boolean
): void {
	const layout = toLayout(items, mobile);
	if (mobile) {
		item.mobileY = 0;
		for (;;) {
			for (item.mobileX = 0; item.mobileX <= GRID_COLUMNS - item.mobileW; item.mobileX++) {
				if (!getFirstCollision(layout, toLayoutItem(item, true))) return;
			}
			item.mobileY += 1;
		}
	}
	item.y = 0;
	for (;;) {
		for (item.x = 0; item.x <= GRID_COLUMNS - item.w; item.x++) {
			if (!getFirstCollision(layout, toLayoutItem(item, false))) return;
		}
		item.y += 1;
	}
}

/**
 * A place for a new item in both arrangements (Blento's `setPositionOfNewItem`): near the
 * viewport's centre row when given, else the first free place from the item's current row. In place.
 */
export function setPositionOfNewItem(
	item: GridItem,
	items: readonly GridItem[],
	viewportCenter?: { gridY: number; isMobile: boolean }
): void {
	const wide = toLayout(items, false);
	const narrow = toLayout(items, true);
	const hit = (mobile: boolean) =>
		getFirstCollision(mobile ? narrow : wide, toLayoutItem(item, mobile)) !== undefined;
	const freeX = (mobile: boolean, step: number) => {
		const key = mobile ? 'mobileX' : 'x';
		const width = mobile ? item.mobileW : item.w;
		for (item[key] = 0; item[key] <= GRID_COLUMNS - width; item[key] += step) {
			if (!hit(mobile)) return;
		}
		item[key] = 0;
	};
	if (viewportCenter) {
		const { gridY, isMobile } = viewportCenter;
		if (isMobile) {
			item.mobileY = Math.floor(Math.max(0, Math.round(gridY - item.mobileH / 2)) / 2) * 2;
			freeX(true, 2);
			item.y = Math.max(0, Math.round(item.mobileY / 2));
			freeX(false, 2);
		} else {
			item.y = Math.max(0, Math.round(gridY - item.h / 2));
			freeX(false, 2);
			item.mobileY = Math.max(0, Math.round(item.y * 2));
			freeX(true, 2);
		}
		return;
	}
	for (;;) {
		let found = false;
		for (item.x = 0; item.x <= GRID_COLUMNS - item.w; item.x++) {
			if (!hit(false)) {
				found = true;
				break;
			}
		}
		if (found) break;
		item.y += 1;
	}
	for (;;) {
		let found = false;
		for (item.mobileX = 0; item.mobileX <= GRID_COLUMNS - item.mobileW; item.mobileX++) {
			if (!hit(true)) {
				found = true;
				break;
			}
		}
		if (found) break;
		item.mobileY += 1;
	}
}

// ---------------------------------------------------------------------------------------------
// Mirroring (Blento's `layout/mirror.ts`)

/** Which arrangement leads: edits there are mirrored to the other. */
export type LayoutMode = 'desktop-leads' | 'mobile-leads' | 'independent';

/**
 * Whether an edit is mirrored to the other arrangement. `editedOn`: 0 never, 1 wide, 2 narrow,
 * 3 both (see `leadOf`); `layoutMode` overrides it.
 */
export function shouldMirror(
	editedOn: number | undefined,
	layoutMode: LayoutMode | undefined,
	editingMobile: boolean
): boolean {
	if (layoutMode) {
		if (layoutMode === 'independent') return false;
		if (layoutMode === 'desktop-leads') return !editingMobile;
		if (layoutMode === 'mobile-leads') return editingMobile;
		return false;
	}
	return (editedOn ?? 0) !== 3;
}

const snapEven = (value: number) => Math.max(2, Math.round(value / 2) * 2);

/** The other arrangement's size of one item, keeping its proportions. In place. */
export function mirrorItemSize(item: GridItem, fromMobile: boolean): void {
	if (fromMobile) {
		item.w = clamp(snapEven(item.mobileW / 2), item.minW ?? 2, item.maxW ?? GRID_COLUMNS);
		item.h = clamp(Math.round(item.mobileH / 2), item.minH ?? 1, item.maxH ?? Infinity);
	} else {
		item.mobileW = Math.min(item.w * 2, GRID_COLUMNS);
		item.mobileH = Math.max(item.h * 2, 2);
	}
}

/** The whole other arrangement from this one: sizes, then a reflow in reading order. In place. */
export function mirrorLayout(items: GridItem[], fromMobile: boolean): void {
	for (const item of items) mirrorItemSize(item, fromMobile);
	const placed: GridItem[] = [];
	const order = fromMobile
		? [...items].sort((a, b) => a.mobileY - b.mobileY || a.mobileX - b.mobileX)
		: [...items].sort((a, b) => a.y - b.y || a.x - b.x);
	for (const item of order) {
		if (fromMobile) {
			item.x = 0;
			item.y = 0;
		} else {
			item.mobileX = 0;
			item.mobileY = 0;
		}
		findValidPosition(item, placed, !fromMobile);
		placed.push(item);
	}
}

// ---------------------------------------------------------------------------------------------
// Which arrangement leads (Blento's `arrangements.ts`)

const CELL_KEYS = ['x', 'y', 'w', 'h', 'mobileX', 'mobileY', 'mobileW', 'mobileH'] as const;
const cellKey = (items: readonly GridItem[]) =>
	JSON.stringify(items.map((item) => CELL_KEYS.map((key) => item[key])));

/**
 * Whether the two arrangements still follow each other, read from the layout itself (page.atmo
 * stores no flag): 1 the wide one leads (the narrow one is its mirror), 2 the narrow one leads, 3
 * independent, 0 empty.
 */
export function editedOnOf(items: readonly GridItem[]): number {
	if (items.length === 0) return 0;
	for (const [fromMobile, bits] of [
		[false, 1],
		[true, 2]
	] as const) {
		const copy = items.map((item) => ({ ...item }));
		mirrorLayout(copy, fromMobile);
		if (cellKey(copy) === cellKey(items)) return bits;
	}
	return 3;
}

/** The lead as a `LayoutMode`. */
export function leadOf(grid: PageNode): LayoutMode | undefined {
	switch (editedOnOf(cellsOf(grid))) {
		case 1:
			return 'desktop-leads';
		case 2:
			return 'mobile-leads';
		case 3:
			return 'independent';
	}
	return undefined;
}

// ---------------------------------------------------------------------------------------------
// The editor's hook

/**
 * After one cell of a grid moved or was resized: the others pushed out of its way and compacted,
 * and, while the arrangements follow each other, the other arrangement mirrored. Grids that are
 * not editable grids are left as they are. For `createPageEditor({ fixGrid: fixGridFor() })`.
 */
export function fixGridFor(options: { mirror?: boolean } = {}) {
	return (
		grid: PageNode,
		moved: string,
		arrangement: 'default' | 'wide',
		previous: PageNode = grid
	): PageNode[] => {
		if (!isEditableGrid(grid)) return childrenOf(grid);
		const mobile = arrangement === 'default';
		const items = cellsOf(grid);
		const item = items.find((entry) => entry.id === moved);
		if (!item) return childrenOf(grid);
		// Which arrangement led before this edit, read from the grid as it was (spec §5.3: the
		// lead is derived from the layout, never stored).
		const old = cellsOf(previous);
		const before = editedOnOf(old);
		// Where it was, so the push direction is right (as Blento's drag passes it).
		const was = old.find((entry) => entry.id === moved);
		const originalPos =
			was && (mobile ? { x: was.mobileX, y: was.mobileY } : { x: was.x, y: was.y });
		fixCollisions(items, item, mobile, false, originalPos);
		if (options.mirror !== false) {
			const bits = before | (mobile ? 2 : 1);
			if (shouldMirror(bits, undefined, mobile)) mirrorLayout(items, mobile);
		}
		return withCells(grid, items);
	};
}
