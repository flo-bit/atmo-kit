/**
 * Card settings into nodes (Blento's editor document code, without runes): a whole node for a new
 * card, and the difference write for an edited one. Pure: the node passed in is changed in place
 * only by `applyCardEdit`; `newCardNode` returns a new object.
 */
import { toColor } from '../../format/color.js';
import type { NodePatch, WriteContext } from '../../types/card.js';
import type { PageNode, PageTask } from '../../types/records.js';
import { PART_KEYS, TEXT_STYLE_KEYS, type Parts } from './kinds.js';
import { CARD_KINDS } from './kinds.js';
import { partsOf, type CardSettings, type CoreCardType } from './cards.js';

type Data = Record<string, unknown>;
type AnyNode = Data & { id: string; children?: AnyNode[] };

const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const isPlain = (value: unknown): value is Data =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
const isBlob = (value: unknown) => isPlain(value) && value.$type === 'blob';
const str = (value: unknown): string | undefined =>
	typeof value === 'string' && value.trim() !== '' ? value : undefined;
const truncate = (value: string | undefined, graphemes: number) => {
	if (value === undefined) return undefined;
	const chars = Array.from(value);
	return chars.length > graphemes ? chars.slice(0, graphemes - 1).join('') + '…' : value;
};

/** Deep equality of stored values; key order and absent-or-undefined do not matter. */
export function sameValue(a: unknown, b: unknown): boolean {
	if (a === b) return true;
	if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
	if (Array.isArray(a) !== Array.isArray(b)) return false;
	if (Array.isArray(a)) {
		const other = b as unknown[];
		return a.length === other.length && a.every((value, index) => sameValue(value, other[index]));
	}
	const left = a as Data;
	const right = b as Data;
	const keys = [...Object.keys(left), ...Object.keys(right)];
	for (const key of keys.filter((name, index) => keys.indexOf(name) === index)) {
		if (left[key] === undefined && right[key] === undefined) continue;
		if (!sameValue(left[key], right[key])) return false;
	}
	return true;
}

function setStyle(node: Data, change: (style: Data) => void): void {
	const style = { ...obj(node.style) };
	change(style);
	if (Object.keys(style).length) node.style = style;
	else delete node.style;
}

/**
 * A card colour as `style.surface` and `style.color`: `base`, `transparent`, `accent`, a palette
 * name (an accent surface of that colour), or undefined (none). A colour that cannot be named stays.
 */
export function writeColor(node: Data, color: string | undefined): void {
	setStyle(node, (style) => {
		if (color === 'base' || color === 'transparent' || color === 'accent') {
			style.surface = color;
			delete style.color;
			return;
		}
		const value = toColor(color);
		if (!value && color) return;
		delete style.surface;
		delete style.color;
		if (value) {
			style.surface = 'accent';
			style.color = value;
		}
	});
}

/**
 * Writes into `target` what changed between two sets of parts, and nothing else: a changed field
 * is set, a removed one deleted, and an object both have (with the same `$type`) is entered, so
 * fields of the node that the card does not know stay where they are.
 */
function patch(target: Data, before: Data, after: Data, keys: Iterable<string>): void {
	for (const key of keys) {
		const from = before[key];
		const to = after[key];
		if (sameValue(from, to)) continue;
		const inside = target[key];
		if (isPlain(from) && isPlain(to) && isPlain(inside) && from.$type === to.$type && !isBlob(to)) {
			patch(inside, from, to, [...Object.keys(from), ...Object.keys(to)]);
			continue;
		}
		if (to === undefined) delete target[key];
		else target[key] = to;
		// Another image: the stored aspect ratio described the old one.
		if (key === 'image' && isBlob(to) && after.aspectRatio === undefined) delete target.aspectRatio;
	}
}

function writeParts(node: Data, before: Parts, after: Parts): void {
	patch(node, before as Data, after as Data, PART_KEYS);
	if (node.kind === undefined) node.kind = 'leaf';
	const from = obj(before.style);
	const to = obj(after.style);
	setStyle(node, (style) => patch(style, from, to, TEXT_STYLE_KEYS));
}

const kindOf = (type: CoreCardType) => CARD_KINDS.get(type.type)!;

/**
 * Writes the difference between two patches of a card type's `write` into `node` (in place): what
 * changed is set, what went is removed, objects of the same `$type` are entered, everything the
 * patches do not name stays. The text style keys are written into `style`; the look is left.
 */
export function applyPatchDifference(node: PageNode, before: NodePatch, after: NodePatch): void {
	const { tasks: _a, ...from } = before;
	const { tasks: _b, ...to } = after;
	void _a;
	void _b;
	writeParts(node as unknown as Data, from as Parts, to as Parts);
}

export interface NewCardOptions {
	/** The node's id. */
	id: string;
	/** Record key (or legacy key) of the page: the key its tasks are filed under. */
	page: string;
	did: string;
	/** A colour for the card (see `writeColor`). Default: none. */
	color?: string;
	/** The node's placement, as stored. Absent: none (the grid places it). */
	placement?: PageNode['placement'];
}

/**
 * The node a new card of `type` with `settings` is (Blento's `newNode`), and the tasks the save
 * must do for it; `{ error }` when these settings cannot be stored yet (an image still to pick).
 */
export function newCardNode(
	type: CoreCardType,
	settings: CardSettings,
	options: NewCardOptions
): { node: PageNode; tasks: PageTask[] } | { error: string } {
	const kind = kindOf(type);
	if (!kind?.parts) return { error: `no page.atmo form for ${type.cardType}` };
	const ctx: WriteContext = { did: options.did, page: options.page, node: options.id };
	const { parts, tasks } = partsOf(kind, settings, ctx);
	if (typeof parts === 'string') return { error: parts };
	const { kind: nodeKind, style, ...rest } = parts;
	const node: AnyNode = { id: options.id, kind: nodeKind ?? 'leaf' } as AnyNode;
	if ((kind.caption ?? 'label') === 'label') {
		const label = truncate(str(settings.label), 300);
		if (label) node.label = label;
	}
	for (const [key, value] of Object.entries(rest)) if (value !== undefined) node[key] = value;
	if (options.placement) node.placement = structuredClone(options.placement);
	writeColor(node, options.color);
	setStyle(node, (own) => Object.assign(own, style));
	return { node: node as unknown as PageNode, tasks };
}

/**
 * Writes changed settings into `node` (in place) as the difference between the parts of `before`
 * and of `after` (Blento's `PageCards.#write`). `type` is the node's type now; `next` the type the
 * settings make it (another kind, when the legacy card type changed). Returns the tasks to drop
 * and to add, or `{ error }` and leaves the node as it is.
 */
export function applyCardEdit(
	node: PageNode,
	edit: {
		type: CoreCardType;
		next?: CoreCardType;
		before: CardSettings;
		after: CardSettings;
		did: string;
		page: string;
	}
): { removed: PageTask[]; added: PageTask[] } | { error: string } {
	const from = kindOf(edit.type);
	const to = kindOf(edit.next ?? edit.type);
	if (!to?.parts) return { error: 'This card is edited where it is shown.' };
	const ctx: WriteContext = { did: edit.did, page: edit.page, node: node.id };
	const before = partsOf(from, edit.before, ctx);
	const after = partsOf(to, edit.after, ctx);
	if (typeof after.parts === 'string') return { error: after.parts };
	const target = node as unknown as Data;
	if (typeof before.parts === 'string') {
		// Never stored with these settings: the node is written as a whole.
		writeParts(target, target as Parts, after.parts);
	} else {
		writeParts(target, before.parts, after.parts);
	}
	if ((to.caption ?? 'label') === 'label') {
		const label = truncate(str(edit.after.label), 300);
		if (label) target.label = label;
		else delete target.label;
	}
	return { removed: typeof before.parts === 'string' ? [] : before.tasks, added: after.tasks };
}
