/**
 * Commands (spec §4.1): pure functions `(doc, args) → { doc, inverse, tasks }`. The document is
 * never changed in place; the result shares every page and node the command did not touch.
 * Applying `inverse` to the result gives back the old document, tasks included.
 *
 * Decisions (E4a):
 * - Inverses are exact: `insertNode`/`removeNode` carry the node and its tasks, `setCells` the
 *   cells as they were, `editCard`/`setStyle` the whole node (`replaceNode`), `removePage`
 *   `restorePage` with the stored CID.
 * - `editCard` uses `ctx.cards` (the host's registry), else the core pack's pure halves.
 * - `setCell` runs `ctx.fixGrid` (E4c's `fixGridFor`) when given: other cells move out of the
 *   way and the other arrangement follows; its inverse restores every cell that moved.
 */
import type { AnyPureCardType, NodePatch } from '../../types/card.js';
import type {
	GridCell,
	PageDocument,
	PageNode,
	PageRecordValue,
	PageTask,
	SiteRecord,
	StoredPage
} from '../../types/records.js';
import { applyPatchDifference, sameValue } from '../../cards/pure/node.js';
import { matchCoreCard } from '../../cards/pure/cards.js';
import {
	childrenOf,
	everyId,
	locate,
	pageOf,
	plain,
	sectionsOf,
	setChildrenAt,
	subtreeIds,
	taskKey,
	tasksOf,
	updateAt,
	withPage
} from './doc.js';
import type {
	CommandCall,
	CommandError,
	CommandName,
	CommandOutcome,
	CommandResult,
	Commands,
	Patch
} from './types.js';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});

/** What commands need besides the document. */
export interface CommandContext {
	/** The card types, for `editCard` (match, level, read, write). */
	cards?: {
		match(node: PageNode): AnyPureCardType | undefined | null;
		byType?(type: string): AnyPureCardType | undefined;
	};
	/**
	 * Fixes collisions after `setCell` moved one cell (E4c). Gets the grid's children with the new
	 * cell set; returns them with others moved. Absent: nothing else moves.
	 */
	fixGrid?(
		grid: PageNode,
		moved: string,
		arrangement: 'default' | 'wide',
		before: PageNode
	): PageNode[];
}

const fail = (code: CommandError['error']['code'], message: string): CommandError => ({
	error: { code, message }
});
const missing = (what: string) => fail('missing', `${what} is gone.`);
const call = <K extends CommandName>(name: K, args: Commands[K]): CommandCall =>
	({ name, args }) as CommandCall;

function done(doc: PageDocument, inverse: CommandCall[], tasks: PageTask[] = []): CommandResult {
	return { doc, inverse, tasks };
}

/** `doc` with these tasks removed (by identity) and those added, tagged with the page's key. */
function swapTasks(
	doc: PageDocument,
	page: StoredPage,
	remove: readonly PageTask[],
	add: readonly PageTask[] = []
): PageDocument {
	const key = taskKey(page);
	const gone = new Set(remove);
	const kept = doc.tasks.filter((task) => !gone.has(task));
	return { ...doc, tasks: [...kept, ...add.map((task) => ({ ...task, page: key }) as PageTask)] };
}

/** Same task, by value. */
const sameTask = (a: PageTask, b: PageTask) => JSON.stringify(a) === JSON.stringify(b);

/**
 * `value` with `patch` applied: `null` removes a key, `undefined` leaves it. A patch that names every
 * key of `value` (an inverse) also restores the key order it lists.
 */
function patchValue<T extends object>(value: T, patch: Patch<Partial<T>>): T {
	const entries = Object.entries(patch as Data);
	const full = Object.keys(value).every((key) => (patch as Data)[key] !== undefined);
	const out = (full ? {} : { ...value }) as Data;
	for (const [key, next] of entries) {
		if (next === undefined) continue;
		if (next === null) delete out[key];
		else out[key] = next === (value as Data)[key] ? next : plain(next);
	}
	return out as T;
}

/**
 * The patch that undoes `patch` on `value`: every key of `value` in its order (unchanged ones by
 * reference, the document is immutable) and `null` for keys the patch adds.
 */
function reversePatch<T extends object>(value: T, patch: Patch<Partial<T>>): Patch<Partial<T>> {
	const out: Data = {};
	for (const [key, old] of Object.entries(value as Data)) {
		out[key] = (patch as Data)[key] === undefined ? old : plain(old);
	}
	for (const key of Object.keys(patch)) {
		if ((patch as Data)[key] !== undefined && !(key in out)) out[key] = null;
	}
	return out as Patch<Partial<T>>;
}

// ---------------------------------------------------------------------------------------------
// Nodes

const insertNode = (doc: PageDocument, args: Commands['insertNode']): CommandOutcome => {
	const page = pageOf(doc, args.page);
	if (!page) return missing('The page');
	const taken = everyId(sectionsOf(page));
	for (const id of subtreeIds(args.node)) {
		if (taken.has(id)) return fail('invalid', `The id ${id} is taken on this page.`);
	}
	let path: number[] = [];
	if (args.parent !== undefined) {
		const parent = locate(doc, args.page, args.parent);
		if (!parent) return missing('The section');
		path = parent.path;
	}
	const node = plain(args.node);
	const next = setChildrenAt(page, path, (children) => {
		const out = [...children];
		out.splice(Math.min(Math.max(args.index ?? out.length, 0), out.length), 0, node);
		return out;
	});
	const tasks = (args.tasks ?? []).map((task) => ({ ...task, page: taskKey(page) }) as PageTask);
	const result = swapTasks(withPage(doc, next), page, [], tasks);
	return done(result, [call('removeNode', { page: args.page, node: node.id })], tasks);
};

const removeNode = (doc: PageDocument, args: Commands['removeNode']): CommandOutcome => {
	const at = locate(doc, args.page, args.node);
	if (!at) return missing('The node');
	const tasks = tasksOf(doc, at.page, subtreeIds(at.node));
	const next = updateAt(at.page, at.path, () => null);
	const result = swapTasks(withPage(doc, next), at.page, tasks);
	return done(result, [
		call('insertNode', {
			page: args.page,
			node: at.node,
			...(at.parent ? { parent: at.parent.id } : {}),
			index: at.index,
			...(tasks.length ? { tasks } : {})
		})
	]);
};

const moveNode = (doc: PageDocument, args: Commands['moveNode']): CommandOutcome => {
	const at = locate(doc, args.page, args.node);
	if (!at) return missing('The node');
	const toPage = args.toPage ?? args.page;
	if (args.parent === args.node) return fail('invalid', 'A node cannot go into itself.');
	if (args.parent !== undefined && subtreeIds(at.node).has(args.parent)) {
		return fail('invalid', 'A node cannot go into itself.');
	}
	const removed = removeNode(doc, { page: args.page, node: args.node });
	if ('error' in removed) return removed;
	const tasks = tasksOf(doc, at.page, subtreeIds(at.node));
	const inserted = insertNode(removed.doc, {
		page: toPage,
		node: at.node,
		...(args.parent !== undefined ? { parent: args.parent } : {}),
		index: args.index,
		...(tasks.length ? { tasks } : {})
	});
	if ('error' in inserted) return inserted;
	return done(inserted.doc, [
		call('moveNode', {
			page: toPage,
			node: args.node,
			...(toPage !== args.page ? { toPage: args.page } : {}),
			...(at.parent ? { parent: at.parent.id } : {}),
			index: at.index
		})
	]);
};

const replaceNode = (doc: PageDocument, args: Commands['replaceNode']): CommandOutcome => {
	const at = locate(doc, args.page, args.node.id);
	if (!at) return missing('The node');
	const old = tasksOf(doc, at.page, subtreeIds(at.node));
	const taken = everyId(sectionsOf(at.page));
	const own = subtreeIds(at.node);
	for (const id of subtreeIds(args.node)) {
		if (taken.has(id) && !own.has(id))
			return fail('invalid', `The id ${id} is taken on this page.`);
	}
	const node = plain(args.node);
	const next = updateAt(at.page, at.path, () => node);
	const tasks = (args.tasks ?? []).map((task) => ({ ...task, page: taskKey(at.page) }) as PageTask);
	const result = swapTasks(withPage(doc, next), at.page, old, tasks);
	return done(
		result,
		[
			call('replaceNode', { page: args.page, node: at.node, ...(old.length ? { tasks: old } : {}) })
		],
		tasks.filter((task) => !old.some((entry) => sameTask(entry, task)))
	);
};

const LOOK_KEYS = ['surface', 'color', 'rotation', 'width'] as const;

const setStyle = (doc: PageDocument, args: Commands['setStyle']): CommandOutcome => {
	const at = locate(doc, args.page, args.node);
	if (!at) return missing('The node');
	const node = plain(at.node) as PageNode & Data;
	const style = { ...obj(node.style) };
	for (const key of LOOK_KEYS) {
		const value = (args.style as Data)[key];
		if (value === undefined) continue;
		if (value === null) delete style[key];
		else style[key] = plain(value);
	}
	if (Object.keys(style).length) node.style = style as PageNode['style'];
	else delete node.style;
	if (args.label !== undefined && !at.parent && args.label !== null) {
		// Decision (E4d, Florian): sections have no headings; a heading is a Heading card. A
		// stored section label is kept as it is (removing it with `null` is allowed).
		return fail('invalid', 'Sections have no headings. Add a Heading card instead.');
	}
	if (args.label !== undefined) {
		if (args.label === null || args.label === '') delete node.label;
		else node.label = Array.from(args.label).slice(0, 300).join('');
	}
	if (sameValue(node, at.node)) return done(doc, []);
	const next = updateAt(at.page, at.path, () => node);
	return done(withPage(doc, next), [call('replaceNode', { page: args.page, node: at.node })]);
};

const editCard = (
	doc: PageDocument,
	args: Commands['editCard'],
	ctx: CommandContext
): CommandOutcome => {
	const at = locate(doc, args.page, args.node);
	if (!at) return missing('The node');
	const type = ctx.cards ? ctx.cards.match(at.node) : matchCoreCard(at.node);
	if (!type || type.level !== 'content') {
		return fail('forbidden', 'This card is moved and removed only.');
	}
	const wctx = { did: doc.did, page: taskKey(at.page), node: at.node.id };
	const before = type.write(type.read(at.node), wctx);
	const after = type.write(args.settings as never, wctx);
	if ('error' in after) return fail('invalid', after.error);
	const node = plain(at.node);
	if ('error' in before) {
		// Never stored with readable settings: the node gets the new fields as a whole.
		applyPatchDifference(node, node as unknown as NodePatch, after);
	} else {
		applyPatchDifference(node, before, after);
	}
	if (node.kind === undefined) node.kind = 'leaf';
	const removedTasks = 'error' in before ? [] : (before.tasks ?? []);
	const addedTasks = (after.tasks ?? []).map((task) => ({
		...task,
		page: taskKey(at.page),
		node: at.node.id
	})) as PageTask[];
	const current = tasksOf(doc, at.page, new Set([at.node.id]));
	// Tasks of the old settings go, the new ones come; tasks from elsewhere stay.
	const drop = current.filter(
		(task) =>
			removedTasks.some((entry) => sameTask({ ...entry, page: task.page } as PageTask, task)) &&
			!addedTasks.some((entry) => sameTask(entry, task))
	);
	const add = addedTasks.filter((task) => !current.some((entry) => sameTask(entry, task)));
	if (sameValue(node, at.node) && !drop.length && !add.length) return done(doc, []);
	const next = updateAt(at.page, at.path, () => node);
	const result = swapTasks(withPage(doc, next), at.page, drop, add);
	return done(
		result,
		[
			call('replaceNode', {
				page: args.page,
				node: at.node,
				...(current.length ? { tasks: current } : {})
			})
		],
		add
	);
};

// ---------------------------------------------------------------------------------------------
// Grid cells

type CellPlacement = { $type?: string; default?: GridCell; wide?: GridCell } & Data;

function setCellOf(
	node: PageNode,
	arrangement: 'default' | 'wide',
	cell: GridCell | null
): PageNode {
	const placement = { ...obj(node.placement) } as CellPlacement;
	placement.$type = 'page.atmo.placement#gridCell';
	if (cell) placement[arrangement] = plain(cell);
	else delete placement[arrangement];
	return { ...node, placement } as PageNode;
}

const cellOf = (node: PageNode, arrangement: 'default' | 'wide') =>
	(obj(node.placement)[arrangement] as GridCell | undefined) ?? null;

const setCells = (doc: PageDocument, args: Commands['setCells']): CommandOutcome => {
	const page = pageOf(doc, args.page);
	if (!page) return missing('The page');
	let next = page;
	const old: { node: string; cell: GridCell | null }[] = [];
	for (const { node: id, cell } of args.cells) {
		const at = locate(withPage(doc, next), args.page, id);
		if (!at) return missing('The node');
		old.push({ node: id, cell: plain(cellOf(at.node, args.arrangement)) });
		next = updateAt(next, at.path, (node) => {
			const placed = setCellOf(node, args.arrangement, cell);
			// A placement that was absent comes back absent.
			const rest = Object.keys(obj(placed.placement)).filter((key) => key !== '$type');
			if (rest.length) return placed;
			const copy = { ...placed } as Data;
			delete copy.placement;
			return copy as PageNode;
		});
	}
	return done(withPage(doc, next), [
		call('setCells', { page: args.page, arrangement: args.arrangement, cells: old })
	]);
};

const setCell = (
	doc: PageDocument,
	args: Commands['setCell'],
	ctx: CommandContext
): CommandOutcome => {
	const at = locate(doc, args.page, args.node);
	if (!at) return missing('The node');
	if (!at.parent) return fail('invalid', 'A section has no cell.');
	const moved = setCellOf(at.node, args.arrangement, args.cell);
	let children = childrenOf(at.parent).map((child) => (child.id === moved.id ? moved : child));
	if (ctx.fixGrid) {
		children = ctx.fixGrid(
			{ ...at.parent, children } as PageNode,
			args.node,
			args.arrangement,
			at.parent
		);
	}
	const before = childrenOf(at.parent);
	// Both arrangements: fixing one may mirror the other.
	let result = doc;
	const inverse: CommandCall[] = [];
	for (const arrangement of ['wide', 'default'] as const) {
		const cells = children
			.filter((child) => {
				const old = before.find((entry) => entry.id === child.id);
				return !old || !sameValue(cellOf(child, arrangement), cellOf(old, arrangement));
			})
			.map((child) => ({ node: child.id, cell: cellOf(child, arrangement) }));
		if (!cells.length) continue;
		const outcome = setCells(result, { page: args.page, arrangement, cells });
		if ('error' in outcome) return outcome;
		result = outcome.doc;
		inverse.unshift(...outcome.inverse);
	}
	return done(result, inverse);
};

// ---------------------------------------------------------------------------------------------
// Sections

const addSection = (doc: PageDocument, args: Commands['addSection']): CommandOutcome => {
	const page = pageOf(doc, args.page);
	if (!page) return missing('The page');
	const section = args.section ?? blankSection(args.preset, args.id);
	if (section.id !== args.id) return fail('invalid', 'The section’s id does not match.');
	return insertNode(doc, { page: args.page, node: section, index: args.index });
};

const moveSection = (doc: PageDocument, args: Commands['moveSection']): CommandOutcome => {
	const at = locate(doc, args.page, args.section);
	if (!at || at.parent) return missing('The section');
	const count = sectionsOf(at.page).length;
	const index = Math.min(Math.max(args.index, 0), count - 1);
	if (index === at.index) return done(doc, []);
	const next = setChildrenAt(at.page, [], (sections) => {
		const out = [...sections];
		const [node] = out.splice(at.index, 1);
		out.splice(index, 0, node);
		return out;
	});
	return done(withPage(doc, next), [
		call('moveSection', { page: args.page, section: args.section, index: at.index })
	]);
};

/** A blank section of a preset (Blento's `newSection`, without the free id). */
export function blankSection(preset: Commands['addSection']['preset'], id: string): PageNode {
	switch (preset) {
		case 'text':
			return {
				id,
				kind: 'leaf',
				preset: 'text',
				content: { $type: 'page.atmo.content#text', text: '', format: 'markdown' }
			} as PageNode;
		case 'links':
			return {
				id,
				kind: 'container',
				preset: 'links',
				layout: { $type: 'page.atmo.layout#flow' },
				style: { width: 'narrow' },
				children: []
			} as PageNode;
		case 'grid':
			return {
				id,
				kind: 'container',
				preset: 'grid',
				layout: {
					$type: 'page.atmo.layout#grid',
					default: { columns: 8 },
					wide: { columns: 8 },
					rows: 'square'
				},
				children: []
			} as PageNode;
		case 'list':
			return {
				id,
				kind: 'container',
				preset: 'list',
				layout: { $type: 'page.atmo.layout#flow' },
				style: { width: 'narrow' }
			} as PageNode;
		case 'profile':
			return {
				id,
				kind: 'leaf',
				preset: 'profile',
				content: { $type: 'page.atmo.content#profile' },
				presentation: { $type: 'page.atmo.presentation#profile', position: 'side' }
			} as PageNode;
	}
}

// ---------------------------------------------------------------------------------------------
// Pages and the site

const addPage = (doc: PageDocument, args: Commands['addPage']): CommandOutcome => {
	if (pageOf(doc, args.rkey)) return fail('invalid', 'That page key is taken.');
	const page: StoredPage = { rkey: args.rkey, cid: null, value: plain(args.page) };
	const pages = [...doc.pages];
	pages.splice(Math.min(Math.max(args.index ?? pages.length, 0), pages.length), 0, page);
	return done({ ...doc, pages }, [call('removePage', { rkey: args.rkey })]);
};

const removePage = (doc: PageDocument, args: Commands['removePage']): CommandOutcome => {
	const index = doc.pages.findIndex((page) => page.rkey === args.rkey);
	if (index < 0) return missing('The page');
	const page = doc.pages[index];
	if (String(doc.site.value.home) === `at://${doc.did}/page.atmo.page/${page.rkey}`) {
		return fail('invalid', 'The home page cannot be removed.');
	}
	const key = taskKey(page);
	const tasks = doc.tasks.filter((task) => task.page === key);
	const result: PageDocument = {
		...doc,
		pages: doc.pages.filter((entry) => entry !== page),
		tasks: doc.tasks.filter((task) => task.page !== key),
		deleted: page.cid ? [...doc.deleted, { rkey: page.rkey, cid: page.cid }] : doc.deleted
	};
	return done(result, [
		call('restorePage', {
			rkey: page.rkey,
			page: page.value,
			cid: page.cid,
			index,
			...(tasks.length ? { tasks } : {}),
			...(page.key ? { key: page.key } : {})
		})
	]);
};

const restorePage = (doc: PageDocument, args: Commands['restorePage']): CommandOutcome => {
	if (pageOf(doc, args.rkey)) return fail('invalid', 'That page is there already.');
	const page: StoredPage = {
		rkey: args.rkey,
		// A pending deletion can be undone against its stored CID. Once the
		// deletion was saved, undo must recreate the page, not swap on a dead CID.
		cid: doc.deleted.find((entry) => entry.rkey === args.rkey)?.cid ?? null,
		value: plain(args.page),
		...(args.key ? { key: args.key } : {})
	};
	const pages = [...doc.pages];
	pages.splice(Math.min(Math.max(args.index, 0), pages.length), 0, page);
	const result: PageDocument = {
		...doc,
		pages,
		tasks: [...doc.tasks, ...plain(args.tasks ?? [])],
		deleted: doc.deleted.filter((entry) => entry.rkey !== args.rkey)
	};
	return done(result, [call('removePage', { rkey: args.rkey })]);
};

const setPage = (doc: PageDocument, args: Commands['setPage']): CommandOutcome => {
	const page = pageOf(doc, args.rkey);
	if (!page) return missing('The page');
	const value = patchValue(page.value, args.patch as Patch<Partial<PageRecordValue>>);
	if (sameValue(value, page.value)) return done(doc, []);
	return done(withPage(doc, { ...page, value }), [
		call('setPage', {
			rkey: args.rkey,
			patch: reversePatch(page.value, args.patch as Patch<Partial<PageRecordValue>>)
		} as Commands['setPage'])
	]);
};

const setHome = (doc: PageDocument, args: Commands['setHome']): CommandOutcome => {
	if (!pageOf(doc, args.rkey)) return missing('The page');
	const home = `at://${doc.did}/page.atmo.page/${args.rkey}`;
	const old = String(doc.site.value.home);
	if (old === home) return done(doc, []);
	return done({ ...doc, site: { ...doc.site, value: { ...doc.site.value, home } as SiteRecord } }, [
		call('setHome', { rkey: old.slice(old.lastIndexOf('/') + 1) })
	]);
};

const setNavigation = (doc: PageDocument, args: Commands['setNavigation']): CommandOutcome => {
	const old = doc.site.value.navigation ?? [];
	const value = { ...doc.site.value } as Data;
	if (args.navigation.length) value.navigation = plain(args.navigation);
	else delete value.navigation;
	if (sameValue(value, doc.site.value)) return done(doc, []);
	return done({ ...doc, site: { ...doc.site, value: value as SiteRecord } }, [
		call('setNavigation', { navigation: plain(old) })
	]);
};

const setTheme = (doc: PageDocument, args: Commands['setTheme']): CommandOutcome => {
	if (args.page !== undefined) {
		const page = pageOf(doc, args.page);
		if (!page) return missing('The page');
		const value = { ...page.value } as Data;
		const old = value.theme;
		if (args.theme === null) delete value.theme;
		else value.theme = plain(args.theme);
		if (sameValue(value, page.value)) return done(doc, []);
		return done(withPage(doc, { ...page, value: value as PageRecordValue }), [
			call('setTheme', { page: args.page, theme: (plain(old) as never) ?? null })
		]);
	}
	const value = { ...doc.site.value } as Data;
	const old = value.theme;
	if (args.theme === null) delete value.theme;
	else value.theme = plain(args.theme);
	if (sameValue(value, doc.site.value)) return done(doc, []);
	return done({ ...doc, site: { ...doc.site, value: value as SiteRecord } }, [
		call('setTheme', { theme: (plain(old) as never) ?? null })
	]);
};

const setSite = (doc: PageDocument, args: Commands['setSite']): CommandOutcome => {
	const value = patchValue(doc.site.value, args.patch as Patch<Partial<SiteRecord>>);
	if (sameValue(value, doc.site.value)) return done(doc, []);
	return done({ ...doc, site: { ...doc.site, value } }, [
		call('setSite', {
			patch: reversePatch(doc.site.value, args.patch as Patch<Partial<SiteRecord>>)
		} as Commands['setSite'])
	]);
};

// ---------------------------------------------------------------------------------------------

const COMMANDS: {
	[K in CommandName]: (doc: PageDocument, args: Commands[K], ctx: CommandContext) => CommandOutcome;
} = {
	insertNode,
	removeNode,
	moveNode,
	setCell,
	setCells,
	editCard,
	setStyle,
	replaceNode,
	addSection,
	moveSection,
	addPage,
	removePage,
	restorePage,
	setPage,
	setHome,
	setNavigation,
	setTheme,
	setSite
};

/** Runs one command. The document passed in is never changed. */
export function applyCommand<K extends CommandName>(
	doc: PageDocument,
	name: K,
	args: Commands[K],
	ctx: CommandContext = {}
): CommandOutcome {
	const command = COMMANDS[name] as (
		doc: PageDocument,
		args: Commands[K],
		ctx: CommandContext
	) => CommandOutcome;
	if (!command) return fail('invalid', `Unknown command ${String(name)}.`);
	return command(doc, args, ctx);
}

/** Runs a list of calls in order (an inverse, a redo); stops at the first that does not apply. */
export function applyCalls(
	doc: PageDocument,
	calls: readonly CommandCall[],
	ctx: CommandContext = {}
): {
	doc: PageDocument;
	inverse: CommandCall[];
	failed?: { call: CommandCall; error: CommandError['error'] };
} {
	let current = doc;
	const inverse: CommandCall[] = [];
	for (const entry of calls) {
		const outcome = applyCommand(current, entry.name, entry.args as never, ctx);
		if ('error' in outcome)
			return { doc: current, inverse, failed: { call: entry, error: outcome.error } };
		current = outcome.doc;
		inverse.unshift(...outcome.inverse);
	}
	return { doc: current, inverse };
}

export const COMMAND_NAMES = Object.keys(COMMANDS) as CommandName[];
