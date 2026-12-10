// @ts-nocheck
// The pure grid algorithms of react-grid-layout 2.4.0 (`react-grid-layout/core`: moveElement,
// collides, getFirstCollision, correctBounds, verticalCompactor), bundled without React.
// MIT License, Copyright (c) 2016 Samuel Reed. https://github.com/react-grid-layout/react-grid-layout
// Blento's grid editor uses these through the package; the kit vendors them so page code needs no React peer.
/* eslint-disable */
// react-grid-layout/dist/chunk-5SVBZTAX.mjs
function collides(l1, l2) {
	if (l1.i === l2.i) return false;
	if (l1.x + l1.w <= l2.x) return false;
	if (l1.x >= l2.x + l2.w) return false;
	if (l1.y + l1.h <= l2.y) return false;
	if (l1.y >= l2.y + l2.h) return false;
	return true;
}
function getFirstCollision(layout, layoutItem) {
	for (let i = 0; i < layout.length; i++) {
		const item = layout[i];
		if (item !== void 0 && collides(item, layoutItem)) return item;
	}
}
function sortLayoutItems(layout, compactType) {
	if (compactType === "horizontal") return sortLayoutItemsByColRow(layout);
	if (compactType === "vertical") return sortLayoutItemsByRowCol(layout);
	if (compactType === "wrap") return sortLayoutItemsByRowCol(layout);
	return [...layout];
}
function sortLayoutItemsByRowCol(layout) {
	return [...layout].sort((a, b) => {
		if (a.y !== b.y) return a.y - b.y;
		return a.x - b.x;
	});
}
function sortLayoutItemsByColRow(layout) {
	return [...layout].sort((a, b) => {
		if (a.x !== b.x) return a.x - b.x;
		return a.y - b.y;
	});
}
function normalizeLayoutGeometry(layout, appendAtBottom = true) {
	let output;
	let bottom2 = 0;
	let append = false;
	for (let index = 0; index < layout.length; index++) {
		const item = layout[index];
		if (item === void 0) continue;
		const x = Number.isFinite(item.x) ? item.x : 0;
		const y = Number.isFinite(item.y) || item.y === 1e400 ? item.y : 0;
		const w = Number.isFinite(item.w) ? item.w : 1;
		const h = Number.isFinite(item.h) ? item.h : 1;
		if (y === 1e400) append = true;
		else bottom2 = Math.max(bottom2, y + h);
		if (x === item.x && y === item.y && w === item.w && h === item.h) continue;
		output ?? (output = layout.slice());
		output[index] = {
			...item,
			x,
			y,
			w,
			h
		};
	}
	if (append && appendAtBottom) {
		output ?? (output = layout.slice());
		for (let index = 0; index < output.length; index++) {
			const item = output[index];
			if (item?.y !== 1e400) continue;
			output[index] = {
				...item,
				y: bottom2
			};
			bottom2 += item.h;
		}
	}
	return output ?? layout;
}
function normalizeLayoutGeometryInPlace(layout, appendAtBottom = true) {
	const normalized = normalizeLayoutGeometry(layout, appendAtBottom);
	if (normalized === layout) return;
	for (let index = 0; index < layout.length; index++) {
		const item = layout[index];
		if (item !== void 0 && normalized[index] !== item) Object.assign(item, normalized[index]);
	}
}
var DragCollisionIndex = class {
	constructor(layout, compactType) {
		this.compactType = compactType;
		this.entries = [];
		this.inputOrder = [];
		this.byItem = /* @__PURE__ */ new Map();
		this.axis = compactType === "horizontal" ? "x" : "y";
		this.cross = this.axis === "x" ? "y" : "x";
		this.size = this.axis === "x" ? "w" : "h";
		this.searchable = compactType !== null;
		for (let order = 0; order < layout.length; order++) {
			const item = layout[order];
			if (item === void 0) continue;
			const entry = {
				item,
				order,
				index: order,
				maxEnd: 0
			};
			this.inputOrder.push(entry);
			const occurrences = this.byItem.get(item);
			if (occurrences === void 0) this.byItem.set(item, [entry]);
			else occurrences.push(entry);
			this.checkCoordinates(item);
		}
		this.sortFromInput();
	}
	/**
	* Order entries exactly as moveElement always has: sortLayoutItems over the
	* layout in input order. Used at construction and whenever a non-finite
	* coordinate makes the comparator inconsistent, because binary insertion
	* needs a total order and NaN does not provide one.
	*/
	sortFromInput() {
		const sorted = sortLayoutItems(this.inputOrder.map((entry) => entry.item), this.compactType);
		const next = /* @__PURE__ */ new Map();
		this.entries = sorted.map((item) => {
			const occurrences = this.byItem.get(item) ?? [];
			const k = next.get(item) ?? 0;
			next.set(item, k + 1);
			const entry = occurrences[k];
			if (entry === void 0) throw new Error("DragCollisionIndex: item has no entry");
			return entry;
		});
		this.refresh(0);
	}
	checkCoordinates(item) {
		if (!Number.isFinite(item.x) || !Number.isFinite(item.y)) this.searchable = false;
	}
	compare(a, b) {
		const primary = a.item[this.axis];
		const otherPrimary = b.item[this.axis];
		if (primary !== otherPrimary) return primary - otherPrimary;
		return a.item[this.cross] - b.item[this.cross] || a.order - b.order;
	}
	refresh(start) {
		let maxEnd = this.entries[start - 1]?.maxEnd ?? -1e400;
		for (let i = start; i < this.entries.length; i++) {
			const entry = this.entries[i];
			if (entry === void 0) continue;
			const end = entry.item[this.axis] + entry.item[this.size];
			maxEnd = Math.max(maxEnd, Number.isNaN(end) ? 1e400 : end);
			entry.maxEnd = maxEnd;
			entry.index = i;
		}
	}
	update(item) {
		this.checkCoordinates(item);
		const occurrences = this.byItem.get(item);
		if (this.compactType === null || occurrences === void 0) return;
		if (!this.searchable) {
			this.sortFromInput();
			return;
		}
		let start = this.entries.length;
		for (let i = occurrences.length - 1; i >= 0; i--) {
			const entry = occurrences[i];
			if (entry === void 0) continue;
			start = Math.min(start, entry.index);
			this.entries.splice(entry.index, 1);
		}
		for (let i = 0; i < occurrences.length; i++) {
			const entry = occurrences[i];
			if (entry === void 0) continue;
			let low = 0;
			let high = this.entries.length;
			while (low < high) {
				const mid = low + high >>> 1;
				const other = this.entries[mid];
				if (other !== void 0 && this.compare(other, entry) < 0) low = mid + 1;
				else high = mid;
			}
			this.entries.splice(low, 0, entry);
			start = Math.min(start, low);
		}
		this.refresh(start);
	}
	getCollisions(item, reverse) {
		let low = 0;
		let high = this.entries.length;
		const start = item[this.axis];
		const end = start + item[this.size];
		if (this.searchable && Number.isFinite(start) && !Number.isNaN(end)) while (low < high) {
			const mid = low + high >>> 1;
			const entry = this.entries[mid];
			if (entry !== void 0 && entry.maxEnd <= start) low = mid + 1;
			else high = mid;
		}
		const collisions = [];
		for (let i = low; i < this.entries.length; i++) {
			const entry = this.entries[i];
			if (entry === void 0) continue;
			if (this.searchable && entry.item[this.axis] >= end) break;
			if (collides(entry.item, item)) collisions.push(entry.item);
		}
		return reverse ? collisions.reverse() : collisions;
	}
};
var DragResolver = class {
	constructor(compactType) {
		this.compactType = compactType;
	}
	move(layout, l, x, y, isUserAction, preventCollision, allowOverlap) {
		if (l.static && l.isDraggable !== true) return [...layout];
		if (l.y === y && l.x === x) return [...layout];
		const oldX = l.x;
		const oldY = l.y;
		if (typeof x === "number") l.x = x;
		if (typeof y === "number") l.y = y;
		l.moved = true;
		const { compactType } = this;
		if (this.collisions === void 0) this.collisions = new DragCollisionIndex(layout, compactType);
		else this.collisions.update(l);
		const movingUp = compactType === "vertical" && typeof y === "number" ? oldY >= y : compactType === "horizontal" && typeof x === "number" ? oldX >= x : false;
		const collisions = this.collisions.getCollisions(l, movingUp);
		const hasCollisions = collisions.length > 0;
		if (hasCollisions && allowOverlap) return cloneLayout(layout);
		if (hasCollisions && preventCollision) {
			l.x = oldX;
			l.y = oldY;
			l.moved = false;
			this.collisions.update(l);
			return layout;
		}
		let resultLayout = [...layout];
		for (let i = 0; i < collisions.length; i++) {
			const collision = collisions[i];
			if (collision === void 0) continue;
			if (collision.moved) continue;
			if (collision.static) resultLayout = this.moveAway(resultLayout, collision, l, isUserAction);
			else resultLayout = this.moveAway(resultLayout, l, collision, isUserAction);
		}
		return resultLayout;
	}
	moveAway(layout, collidesWith, itemToMove, isUserAction) {
		const { compactType } = this;
		const compactH = compactType === "horizontal" || compactType === "wrap";
		const compactV = compactType === "vertical";
		const preventCollision = collidesWith.static;
		if (isUserAction) {
			isUserAction = false;
			const fakeItem = {
				x: compactH ? Math.max(collidesWith.x - itemToMove.w, 0) : itemToMove.x,
				y: compactV ? Math.max(collidesWith.y - itemToMove.h, 0) : itemToMove.y,
				w: itemToMove.w,
				h: itemToMove.h,
				i: "-1"
			};
			const firstCollision = getFirstCollision(layout, fakeItem);
			const collisionNorth = firstCollision !== void 0 && firstCollision.y + firstCollision.h > collidesWith.y;
			const collisionWest = firstCollision !== void 0 && collidesWith.x + collidesWith.w > firstCollision.x;
			if (!firstCollision) return this.move(layout, itemToMove, compactH ? fakeItem.x : void 0, compactV ? fakeItem.y : void 0, isUserAction, preventCollision);
			if (collisionNorth && compactV) return this.move(layout, itemToMove, void 0, itemToMove.y + 1, isUserAction, preventCollision);
			if (collisionNorth && compactType === null) {
				const newCollidesY = itemToMove.y;
				collidesWith.y = newCollidesY;
				itemToMove.y = newCollidesY + collidesWith.h;
				return [...layout];
			}
			if (collisionWest && compactH) return this.move(layout, collidesWith, itemToMove.x, void 0, isUserAction, preventCollision);
		}
		const newX = compactH ? itemToMove.x + 1 : void 0;
		const newY = compactV ? itemToMove.y + 1 : void 0;
		if (newX === void 0 && newY === void 0) return [...layout];
		return this.move(layout, itemToMove, newX, newY, isUserAction, preventCollision);
	}
};
function bottom(layout) {
	let max = 0;
	for (let i = 0; i < layout.length; i++) {
		const item = layout[i];
		if (item !== void 0) {
			const bottomY = item.y + item.h;
			if (bottomY > max) max = bottomY;
		}
	}
	return max;
}
function getStatics(layout) {
	return layout.filter((l) => l.static === true);
}
function cloneLayoutItem(layoutItem) {
	return {
		i: layoutItem.i,
		x: layoutItem.x,
		y: layoutItem.y,
		w: layoutItem.w,
		h: layoutItem.h,
		minW: layoutItem.minW,
		maxW: layoutItem.maxW,
		minH: layoutItem.minH,
		maxH: layoutItem.maxH,
		moved: Boolean(layoutItem.moved),
		static: Boolean(layoutItem.static),
		isDraggable: layoutItem.isDraggable,
		isResizable: layoutItem.isResizable,
		resizeHandles: layoutItem.resizeHandles,
		constraints: layoutItem.constraints,
		isBounded: layoutItem.isBounded
	};
}
function cloneLayout(layout) {
	const newLayout = new Array(layout.length);
	for (let i = 0; i < layout.length; i++) {
		const item = layout[i];
		if (item !== void 0) newLayout[i] = cloneLayoutItem(item);
	}
	return newLayout;
}
function advanceRows(y, steps) {
	if (Number.isInteger(y)) return y + steps;
	if (y < 0) {
		const advance = Math.min(steps, Math.ceil(-y));
		y += advance;
		steps -= advance;
	}
	while (steps > 0) {
		const boundary = y < 1 ? 1 : 2 ** (Math.floor(Math.log2(y)) + 1);
		const withinRange = Math.min(steps, Math.ceil(boundary - y) - 1);
		if (withinRange > 0) {
			y += withinRange;
			steps -= withinRange;
		}
		if (steps > 0) {
			y++;
			steps--;
		}
	}
	return y;
}
function pushBlocker(heap, blocker) {
	let index = heap.length;
	heap.push(blocker);
	while (index > 0) {
		const parent = Math.floor((index - 1) / 2);
		if (heap[parent].order <= blocker.order) break;
		heap[index] = heap[parent];
		index = parent;
	}
	heap[index] = blocker;
}
function popBlocker(heap) {
	const last = heap.pop();
	if (heap.length === 0) return;
	let index = 0;
	while (index * 2 + 1 < heap.length) {
		let child = index * 2 + 1;
		if (child + 1 < heap.length && heap[child + 1].order < heap[child].order) child++;
		if (last.order <= heap[child].order) break;
		heap[index] = heap[child];
		index = child;
	}
	heap[index] = last;
}
function correctStatic(item, colliders) {
	const blockers = [];
	for (let order = 0; order < colliders.length; order++) {
		const other = colliders[order];
		if (other.i === item.i) continue;
		if (other.x + other.w <= item.x || other.x >= item.x + item.w) continue;
		blockers.push({
			item: other,
			order
		});
	}
	blockers.sort((a, b) => a.item.y - b.item.y);
	const active = [];
	let next = 0;
	for (;;) {
		while (next < blockers.length && !(item.y + item.h <= blockers[next].item.y)) pushBlocker(active, blockers[next++]);
		while (active.length > 0 && item.y >= active[0].item.y + active[0].item.h) popBlocker(active);
		if (active.length === 0) return;
		const collision = active[0].item;
		item.y = advanceRows(item.y, Math.max(1, Math.ceil(collision.y + collision.h - item.y)));
	}
}
function correctBounds(layout, bounds) {
	normalizeLayoutGeometryInPlace(layout, false);
	const collidesWith = getStatics(layout);
	for (let i = 0; i < layout.length; i++) {
		const l = layout[i];
		if (l === void 0) continue;
		if (l.x + l.w > bounds.cols) l.x = bounds.cols - l.w;
		if (l.x < 0) {
			l.x = 0;
			l.w = bounds.cols;
		}
		if (l.y === 1e400) l.y = bottom(collidesWith.filter((item) => Number.isFinite(item.y)));
		if (!l.static) collidesWith.push(l);
		else correctStatic(l, collidesWith);
	}
	return layout;
}
function moveElement(layout, l, x, y, isUserAction, preventCollision, compactType, _cols, allowOverlap) {
	return new DragResolver(compactType).move(layout, l, x, y, isUserAction, preventCollision, allowOverlap);
}
// react-grid-layout/dist/chunk-CDKXNNIP.mjs
var VERTICAL = {
	pos: "y",
	size: "h",
	cross: "x",
	crossSize: "w",
	compare(a, b) {
		if (a.y !== b.y) return a.y - b.y;
		return a.x - b.x;
	}
};
var HORIZONTAL = {
	pos: "x",
	size: "w",
	cross: "y",
	crossSize: "h",
	compare(a, b) {
		if (a.x !== b.x) return a.x - b.x;
		return a.y - b.y;
	}
};
var BAND = 8;
var MAX_COLUMNS = 48;
var MAX_PLACED_CELLS = 32;
var MAX_PENDING_CELLS = 8;
var MAX_CELLS_PER_ITEM = 4096;
function band(row) {
	return Math.floor(row / BAND);
}
function indexable(layout, cols) {
	if (!Number.isInteger(cols) || cols < 1 || cols > MAX_COLUMNS) return false;
	const ids = /* @__PURE__ */ new Set();
	for (let i = 0; i < layout.length; i++) {
		const item = layout[i];
		if (item === void 0) return false;
		if (ids.has(item.i)) return false;
		ids.add(item.i);
		const { x, y, w, h } = item;
		if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
		if (!Number.isInteger(w) || !Number.isInteger(h)) return false;
		if (x < 0 || y < 0 || w < 1 || h < 1) return false;
		if (w > cols || x + w > MAX_COLUMNS) return false;
		if (!Number.isSafeInteger(y + h)) return false;
		if (w * (band(y + h - 1) - band(y) + 1) > MAX_CELLS_PER_ITEM) return false;
	}
	return true;
}
var PlacedIndex = class {
	constructor(initial) {
		/** Row band, then column, to ascending indices. Nested so no key aliases. */
		this.cells = /* @__PURE__ */ new Map();
		/** Column to its occupied bands, ascending, so walks skip empty bands. */
		this.columnBands = /* @__PURE__ */ new Map();
		this.items = [];
		for (let i = 0; i < initial.length; i++) this.push(initial[i]);
	}
	/**
	* Indexing costs one write per cell up front, so build it only when the
	* layout's cells come to at most MAX_PLACED_CELLS per movable item. A layout
	* with nothing to move, or with a few movers among huge statics, keeps the
	* plain scans.
	*/
	static worthwhile(layout) {
		let cells = 0;
		let movable = 0;
		for (let i = 0; i < layout.length; i++) {
			const item = layout[i];
			if (!item.static) movable++;
			cells += item.w * (band(item.y + item.h - 1) - band(item.y) + 1);
		}
		return cells <= MAX_PLACED_CELLS * movable;
	}
	cell(column, rowBand) {
		return this.cells.get(rowBand)?.get(column);
	}
	push(item) {
		const index = this.items.length;
		this.items.push(item);
		const last = band(item.y + item.h - 1);
		for (let b = band(item.y); b <= last; b++) {
			let row = this.cells.get(b);
			if (row === void 0) this.cells.set(b, row = /* @__PURE__ */ new Map());
			for (let column = item.x; column < item.x + item.w; column++) {
				const cell = row.get(column);
				if (cell !== void 0) {
					cell.push(index);
					continue;
				}
				row.set(column, [index]);
				let bands = this.columnBands.get(column);
				if (bands === void 0) this.columnBands.set(column, bands = []);
				bands.splice(firstAfter(bands, b), 0, b);
			}
		}
	}
	/** Same result as getFirstCollision(compareWith, item). */
	firstCollision(item) {
		const first = band(item.y);
		const last = band(item.y + item.h - 1);
		if ((last - first + 1) * item.w * 2 > this.items.length) {
			for (let index = 0; index < this.items.length; index++) if (collides(this.items[index], item)) return this.items[index];
			return;
		}
		let best = 1e400;
		for (let b = first; b <= last; b++) for (let column = item.x; column < item.x + item.w; column++) {
			const cell = this.cell(column, b);
			if (cell === void 0) continue;
			for (let k = 0; k < cell.length; k++) {
				const index = cell[k];
				if (index >= best) break;
				if (collides(this.items[index], item)) {
					best = index;
					break;
				}
			}
		}
		return best === 1e400 ? void 0 : this.items[best];
	}
	/**
	* Same result as the plain firstReachableCollision scan: the smallest step
	* count over items that overlap on the cross axis. Visiting order does not
	* matter because the scan keeps a strict minimum.
	*/
	firstReachable(item, axis, start, consider) {
		let steps = Math.ceil(start);
		const seen = /* @__PURE__ */ new Set();
		const visit = (cell) => {
			if (cell === void 0) return;
			for (let k = 0; k < cell.length; k++) {
				const index = cell[k];
				if (seen.has(index)) continue;
				seen.add(index);
				steps = consider(this.items[index], steps);
			}
		};
		if (axis.pos === "x") {
			const first = band(item.y);
			const last = band(item.y + item.h - 1);
			if ((last - first + 1) * (start + item.w) * 2 > this.items.length) {
				for (let index = 0; index < this.items.length; index++) steps = consider(this.items[index], steps);
				return steps;
			}
			for (let b = first; b <= last; b++) for (let column = 0; column < start + item.w; column++) visit(this.cell(column, b));
			return steps;
		}
		const top = band(start + item.h - 1);
		for (let column = item.x; column < item.x + item.w; column++) {
			const bands = this.columnBands.get(column);
			if (bands === void 0) continue;
			for (let k = firstAfter(bands, top) - 1; k >= 0; k--) {
				const b = bands[k];
				if (Math.floor(start - (b + 1) * BAND) + 1 >= steps) break;
				visit(this.cell(column, b));
			}
		}
		return steps;
	}
};
var PendingIndex = class {
	constructor(layout, axis) {
		this.axis = axis;
		/** Cross unit, then main-axis band, to ascending indices. */
		this.cells = /* @__PURE__ */ new Map();
		this.indices = /* @__PURE__ */ new Map();
		for (let index = 0; index < layout.length; index++) {
			const item = layout[index];
			if (item === void 0 || item.static) continue;
			this.indices.set(item, index);
			this.place(item, item[axis.pos], index, true);
		}
	}
	firstUnit(item) {
		return this.axis.pos === "y" ? item.x : band(item.y);
	}
	lastUnit(item) {
		return this.axis.pos === "y" ? item.x + item.w - 1 : band(item.y + item.h - 1);
	}
	place(item, pos, index, add) {
		const firstUnit = this.firstUnit(item);
		const lastUnit = this.lastUnit(item);
		const lastBand = band(pos + item[this.axis.size] - 1);
		for (let unit = firstUnit; unit <= lastUnit; unit++) {
			let bands = this.cells.get(unit);
			if (bands === void 0) this.cells.set(unit, bands = /* @__PURE__ */ new Map());
			for (let b = band(pos); b <= lastBand; b++) {
				let cell = bands.get(b);
				if (cell === void 0) bands.set(b, cell = []);
				const at = firstAfter(cell, index - 1);
				if (add) cell.splice(at, 0, index);
				else if (cell[at] === index) cell.splice(at, 1);
			}
		}
	}
	/**
	* Each push rewrites an item's cells, so wide items cost more to track than
	* the scan they save. Build the index only when the average movable item
	* covers at most MAX_PENDING_CELLS cells.
	*/
	static worthwhile(layout, axis) {
		let cells = 0;
		let movable = 0;
		for (let i = 0; i < layout.length; i++) {
			const item = layout[i];
			if (item.static) continue;
			movable++;
			const cross = axis.pos === "y" ? item.w : band(item.y + item.h - 1) - band(item.y) + 1;
			const along = band(item[axis.pos] + item[axis.size] - 1) - band(item[axis.pos]) + 1;
			cells += cross * along;
		}
		return cells <= MAX_PENDING_CELLS * movable;
	}
	/** Record that `item` moved along the main axis from `from`. */
	moved(item, from) {
		const index = this.indices.get(item);
		if (index === void 0 || item[this.axis.pos] === from) return;
		this.place(item, from, index, false);
		this.place(item, item[this.axis.pos], index, true);
	}
	/** Ascending indices after `after` that overlap `item`'s cells now. */
	candidates(item, after) {
		let out = [];
		const firstUnit = this.firstUnit(item);
		const lastUnit = this.lastUnit(item);
		const pos = item[this.axis.pos];
		const lastBand = band(pos + item[this.axis.size] - 1);
		for (let unit = firstUnit; unit <= lastUnit; unit++) {
			const bands = this.cells.get(unit);
			if (bands === void 0) continue;
			for (let b = band(pos); b <= lastBand; b++) {
				const cell = bands.get(b);
				if (cell !== void 0) out = mergeAfter(out, cell, after);
			}
		}
		return out;
	}
};
function mergeAfter(merged, cell, after) {
	let k = firstAfter(cell, after);
	if (k === cell.length) return merged;
	const out = [];
	let m = 0;
	while (m < merged.length || k < cell.length) {
		const a = m < merged.length ? merged[m] : 1e400;
		const b = k < cell.length ? cell[k] : 1e400;
		if (a <= b) {
			out.push(a);
			m++;
			if (a === b) k++;
		} else {
			out.push(b);
			k++;
		}
	}
	return out;
}
function firstAfter(list, from) {
	let lo = 0;
	let hi = list.length;
	while (lo < hi) {
		const mid = lo + hi >> 1;
		if (list[mid] <= from) lo = mid + 1;
		else hi = mid;
	}
	return lo;
}
function firstPositions(layout, key) {
	const positions = /* @__PURE__ */ new Map();
	for (let i = 0; i < layout.length; i++) {
		const item = layout[i];
		if (item === void 0) continue;
		const itemKey = key(item);
		if (!positions.has(itemKey)) positions.set(itemKey, i);
	}
	return positions;
}
function collisionContext(layout, hasStatics) {
	return {
		layout,
		firstIndices: firstPositions(layout, (item) => item.i),
		hasStatics: hasStatics ?? getStatics(layout).length > 0
	};
}
function resolveCollision(context, item, moveToCoord, axis, itemIndex) {
	const from = item[axis.pos];
	item[axis.pos] += 1;
	if (context.pending) {
		const candidates = context.pending.candidates(item, itemIndex);
		for (let k = 0; k < candidates.length; k++) {
			const otherItem = context.layout[candidates[k]];
			if (collides(item, otherItem)) {
				if (context.pushes) context.pushes.count++;
				resolveCollision(context, otherItem, moveToCoord + item[axis.size], axis, context.firstIndices.get(otherItem.i) ?? -1);
			}
		}
		item[axis.pos] = moveToCoord;
		context.pending.moved(item, from);
		return;
	}
	for (let i = itemIndex + 1; i < context.layout.length; i++) {
		const otherItem = context.layout[i];
		if (otherItem === void 0) continue;
		if (otherItem.static) continue;
		if (!context.hasStatics && otherItem.y > item.y + item.h) break;
		if (collides(item, otherItem)) {
			if (context.pushes) context.pushes.count++;
			resolveCollision(context, otherItem, moveToCoord + item[axis.size], axis, context.firstIndices.get(otherItem.i) ?? -1);
		}
	}
	item[axis.pos] = moveToCoord;
}
function firstCollision(compareWith, item, placed) {
	return placed ? placed.firstCollision(item) : getFirstCollision(compareWith, item);
}
function moveTowardOrigin(compareWith, item, axis, placed) {
	const start = item[axis.pos];
	if (!(start > 0) || firstCollision(compareWith, item, placed)) return;
	const reach = (other, steps2) => reachSteps(item, other, axis, start, steps2);
	let steps = Math.ceil(start);
	if (placed) steps = placed.firstReachable(item, axis, start, reach);
	else for (let i = 0; i < compareWith.length; i++) {
		const other = compareWith[i];
		if (other !== void 0) steps = reach(other, steps);
	}
	item[axis.pos] = start - steps;
}
function reachSteps(item, other, axis, start, steps) {
	if (other.i === item.i) return steps;
	if (item[axis.cross] + item[axis.crossSize] <= other[axis.cross]) return steps;
	if (item[axis.cross] >= other[axis.cross] + other[axis.crossSize]) return steps;
	const distance = Math.max(1, Math.floor(start - (other[axis.pos] + other[axis.size])) + 1);
	if (distance >= steps) return steps;
	const position = start - distance;
	if (position + item[axis.size] <= other[axis.pos]) return steps;
	if (position >= other[axis.pos] + other[axis.size]) return steps;
	return distance;
}
var WORTHWHILE_JUMP = 8;
function verticalRelation(y, h, other) {
	const end = y + h;
	return (end < other.y ? 0 : end === other.y ? 1 : 2) * 2 + (y >= other.y + other.h ? 1 : 0);
}
function nextCollisionRow(compareWith, item, y) {
	let steps = 1e400;
	for (let index = 0; index < compareWith.length; index++) {
		const other = compareWith[index];
		if (other === void 0 || other.i === item.i) continue;
		const enter = Math.floor(other.y - item.h - y) + 1;
		const touch = Math.ceil(other.y - item.h - y);
		const leave = Math.ceil(other.y + other.h - y);
		let candidate = 1e400;
		if (enter > 0) candidate = Math.min(candidate, enter);
		if (touch > 0) candidate = Math.min(candidate, touch);
		if (leave > 0) candidate = Math.min(candidate, leave);
		if (!Number.isFinite(candidate)) continue;
		const base = verticalRelation(y, item.h, other);
		while (candidate > 1 && verticalRelation(advanceRows(y, candidate - 1), item.h, other) !== base) candidate--;
		steps = Math.min(steps, candidate);
	}
	return Number.isFinite(steps) ? advanceRows(y, steps) : 1e400;
}
function wrapOverflow(compareWith, item, fullLayout, axis, cols, state, placed, pushes) {
	if (axis.pos !== "x" || !(item.x + item.w > cols)) return state;
	item.x = cols - item.w;
	item.y++;
	moveTowardOrigin(compareWith, item, axis, placed);
	state ?? (state = {
		wait: 0,
		backoff: 0
	});
	const previous = state.previous;
	state.previous = void 0;
	if (state.wait > 0) {
		state.wait--;
		return state;
	}
	const coordinates = pushes ? void 0 : [];
	let unchanged = previous?.x === item.x && (pushes === void 0 || previous.pushes === pushes.count);
	for (let index = 0; coordinates && index < fullLayout.length; index++) {
		const other = fullLayout[index];
		if (other === void 0) continue;
		const y = other === item ? 0 : other.y;
		coordinates[index * 2] = other.x;
		coordinates[index * 2 + 1] = y;
		if (previous?.coordinates?.[index * 2] !== other.x || previous?.coordinates?.[index * 2 + 1] !== y) unchanged = false;
	}
	let jumped = false;
	if (unchanged && previous) {
		const next = Math.min(nextCollisionRow(compareWith, item, previous.y), nextCollisionRow(fullLayout, item, previous.y));
		if (Number.isFinite(next) && next > item.y) {
			jumped = next - item.y >= WORTHWHILE_JUMP;
			item.y = next;
			item.x = cols - item.w;
			moveTowardOrigin(compareWith, item, axis, placed);
		}
	}
	if (previous && !jumped) {
		state.backoff = state.backoff * 2 + 1;
		state.wait = state.backoff;
		return state;
	}
	if (jumped) state.backoff = 0;
	state.previous = {
		x: item.x,
		y: item.y,
		coordinates,
		pushes: pushes?.count
	};
	return state;
}
function compactItem(compareWith, item, fullLayout, axis, cols, maxY, context, placed) {
	item.x = Math.max(item.x, 0);
	item.y = Math.max(item.y, 0);
	if (axis.pos === "y") item[axis.pos] = Math.min(maxY, item[axis.pos]);
	moveTowardOrigin(compareWith, item, axis, placed);
	let wrap;
	let collision;
	while ((collision = firstCollision(compareWith, item, placed)) !== void 0) {
		context ?? (context = collisionContext(fullLayout));
		resolveCollision(context, item, collision[axis.pos] + collision[axis.size], axis, context.firstIndices.get(item.i) ?? -1);
		wrap = wrapOverflow(compareWith, item, fullLayout, axis, cols, wrap, placed, context.pushes);
	}
	item[axis.pos] = Math.max(item[axis.pos], 0);
	return item;
}
function classicCompactor(axis) {
	return {
		type: axis.pos === "y" ? "vertical" : "horizontal",
		allowOverlap: false,
		compact(layout, cols) {
			layout = normalizeLayoutGeometry(layout);
			const compareWith = getStatics(layout);
			let maxY = axis.pos === "y" ? bottom(compareWith) : 0;
			const sorted = [...layout].sort(axis.compare);
			const originalIndices = firstPositions(layout, (item) => item);
			const indexed = indexable(sorted, cols);
			const placed = indexed && PlacedIndex.worthwhile(sorted) ? new PlacedIndex(compareWith) : void 0;
			const context = {
				...collisionContext(sorted, compareWith.length > 0),
				pending: indexed && compareWith.length > 0 && PendingIndex.worthwhile(sorted, axis) ? new PendingIndex(sorted, axis) : void 0,
				pushes: indexed ? { count: 0 } : void 0
			};
			const out = new Array(layout.length);
			for (let i = 0; i < sorted.length; i++) {
				const sortedItem = sorted[i];
				if (sortedItem === void 0) continue;
				let item = cloneLayoutItem(sortedItem);
				if (!item.static) {
					item = compactItem(compareWith, item, sorted, axis, cols, maxY, context, placed);
					if (axis.pos === "y") maxY = Math.max(maxY, item.y + item.h);
					compareWith.push(item);
					placed?.push(item);
				}
				const originalIndex = originalIndices.get(sortedItem) ?? -1;
				out[originalIndex] = item;
				item.moved = false;
			}
			return out;
		}
	};
}
var verticalCompactor = classicCompactor(VERTICAL);
var horizontalCompactor = classicCompactor(HORIZONTAL);
var noCompactor = {
	type: null,
	allowOverlap: false,
	compact(layout, _cols) {
		return cloneLayout(normalizeLayoutGeometry(layout));
	}
};
({ ...verticalCompactor });
({ ...horizontalCompactor });
({ ...noCompactor });
export { collides, correctBounds, getFirstCollision, moveElement, verticalCompactor };
