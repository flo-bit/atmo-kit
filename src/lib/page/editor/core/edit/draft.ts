/**
 * Drafts: Blento's page and section edits (`pages.ts`, `stack.ts`, `links.ts`, `lists.ts`,
 * `text.ts`, `look.ts`, `tree.ts`) work by changing a document in place. Here they run on a
 * mutable copy (`DraftDoc`), and `diffCalls` turns what changed into the core's commands, so every
 * edit goes through `run`/`runAll` with undo, history and drafts like any other.
 *
 * `editCalls(doc, (draft) => addPage(draft, …))` → `CommandCall[]` for `editor.runAll`.
 */
import type { PageDocument, PageNode, PageTask, StoredPage } from '../../../types/records.js';
import { sameValue } from '../../../cards/pure/node.js';
import type { CommandCall } from '../types.js';

type Data = Record<string, unknown>;

/** A node as Blento's editor code sees it. */
export type AnyNode = Data & { id: string; children?: AnyNode[] };

/** A page of a draft: always has `key` (the name tasks use), and a loosely typed value. */
export interface DraftPage {
	rkey: string;
	key: string;
	cid: string | null;
	value: Data;
}

/** A mutable copy of a `PageDocument`, in the shape Blento's editor code works on. */
export interface DraftDoc {
	did: string;
	origin: PageDocument['origin'];
	site: { cid: string | null; value: Data };
	pages: DraftPage[];
	tasks: PageTask[];
	deleted: { rkey: string; cid: string | null }[];
	/** Nothing is stored and the first page has not been chosen yet (`startSite`). */
	blank?: boolean;
}

/** Whether `startSite` can run: a new site whose home page has no kind yet. */
export const isBlank = (doc: PageDocument) =>
	doc.origin === 'blank' &&
	doc.site.cid === null &&
	doc.pages.length === 1 &&
	doc.pages[0].value.preset === undefined;

export function toDraft(doc: PageDocument): DraftDoc {
	const copy = structuredClone(doc);
	return {
		did: copy.did,
		origin: copy.origin,
		site: { cid: copy.site.cid, value: copy.site.value as unknown as Data },
		pages: copy.pages.map((page) => ({
			rkey: page.rkey,
			key: page.key ?? page.rkey,
			cid: page.cid,
			value: page.value as unknown as Data
		})),
		tasks: copy.tasks,
		deleted: copy.deleted,
		...(isBlank(doc) ? { blank: true } : {})
	};
}

function idsOf(node: PageNode, out = new Set<string>()): Set<string> {
	out.add(node.id);
	for (const child of Array.isArray(node.children) ? (node.children as PageNode[]) : []) {
		idsOf(child, out);
	}
	return out;
}

const sectionsOf = (value: Data): PageNode[] =>
	Array.isArray(value.sections) ? (value.sections as PageNode[]) : [];

const PAGE_FIELDS = ['title', 'description', 'path', 'icon', 'openGraphImage', 'preset'] as const;
const SITE_FIELDS = [
	'name',
	'description',
	'canonicalUrl',
	'icon',
	'openGraphImage',
	'publication'
] as const;

/** Commands for a page's sections: removals, insertions, moves, then replacements. */
function sectionCalls(
	rkey: string,
	before: PageNode[],
	after: PageNode[],
	tasksIn: (node: PageNode) => PageTask[]
): CommandCall[] {
	const calls: CommandCall[] = [];
	const afterIds = new Set(after.map((node) => node.id));
	const beforeIds = new Set(before.map((node) => node.id));
	for (const node of before) {
		if (!afterIds.has(node.id))
			calls.push({ name: 'removeNode', args: { page: rkey, node: node.id } });
	}
	// Kept sections in their old order; new ones are inserted at their final index, in order.
	let order = before.filter((node) => afterIds.has(node.id)).map((node) => node.id);
	after.forEach((node, index) => {
		if (beforeIds.has(node.id)) return;
		const tasks = tasksIn(node);
		calls.push({
			name: 'insertNode',
			args: { page: rkey, node, index, ...(tasks.length ? { tasks } : {}) }
		});
		order.splice(index, 0, node.id);
	});
	after.forEach((node, index) => {
		const at = order.indexOf(node.id);
		if (at === index) return;
		calls.push({ name: 'moveSection', args: { page: rkey, section: node.id, index } });
		order = order.filter((id) => id !== node.id);
		order.splice(index, 0, node.id);
	});
	for (const node of after) {
		if (!beforeIds.has(node.id)) continue;
		const old = before.find((entry) => entry.id === node.id)!;
		if (!sameValue(old, node)) {
			// The section's tasks as the draft has them: kept, dropped or added with its nodes.
			const tasks = tasksIn(node);
			calls.push({
				name: 'replaceNode',
				args: { page: rkey, node, ...(tasks.length ? { tasks } : {}) }
			});
		}
	}
	return calls;
}

/**
 * The commands that turn `doc` into `draft`. Pages added and removed, page fields, sections
 * (inserted, removed, moved, replaced), the site's fields, home, navigation and theme. Tasks that
 * appear for new nodes travel with them; tasks of removed pages go with `removePage`.
 */
export function diffCalls(doc: PageDocument, draft: DraftDoc): CommandCall[] {
	const calls: CommandCall[] = [];
	const after = new Map(draft.pages.map((page) => [page.rkey, page]));
	const before = new Map(doc.pages.map((page) => [page.rkey, page]));

	// New pages first (with every section), so links and navigation can point at them.
	draft.pages.forEach((page, index) => {
		if (before.has(page.rkey)) return;
		calls.push({
			name: 'addPage',
			args: { rkey: page.rkey, page: page.value as unknown as StoredPage['value'], index }
		});
		const tasks = draft.tasks.filter((task) => task.page === page.key);
		if (tasks.length) {
			// Tasks of a new page's nodes: each section again with its tasks.
			for (const node of sectionsOf(page.value)) {
				const ids = idsOf(node);
				const own = tasks.filter((task) => ids.has(task.node));
				if (own.length) {
					calls.push({ name: 'replaceNode', args: { page: page.rkey, node, tasks: own } });
				}
			}
		}
	});

	for (const page of draft.pages) {
		const old = before.get(page.rkey);
		if (!old) continue;
		const patch: Data = {};
		for (const key of PAGE_FIELDS) {
			const from = (old.value as unknown as Data)[key];
			const to = page.value[key];
			if (!sameValue(from, to)) patch[key] = to === undefined ? null : to;
		}
		if (Object.keys(patch).length)
			calls.push({ name: 'setPage', args: { rkey: page.rkey, patch } });
		if (!sameValue((old.value as unknown as Data).theme, page.value.theme)) {
			calls.push({
				name: 'setTheme',
				args: { page: page.rkey, theme: (page.value.theme as never) ?? null }
			});
		}
		const key = page.key;
		calls.push(
			...sectionCalls(
				page.rkey,
				sectionsOf(old.value as unknown as Data),
				sectionsOf(page.value),
				(node) => {
					const ids = idsOf(node);
					return draft.tasks.filter((task) => task.page === key && ids.has(task.node));
				}
			)
		);
	}

	const site = doc.site.value as unknown as Data;
	const next = draft.site.value;
	const sitePatch: Data = {};
	for (const key of SITE_FIELDS) {
		if (!sameValue(site[key], next[key]))
			sitePatch[key] = next[key] === undefined ? null : next[key];
	}
	if (Object.keys(sitePatch).length) calls.push({ name: 'setSite', args: { patch: sitePatch } });
	if (!sameValue(site.theme, next.theme)) {
		calls.push({ name: 'setTheme', args: { theme: (next.theme as never) ?? null } });
	}
	if (!sameValue(site.navigation, next.navigation)) {
		calls.push({
			name: 'setNavigation',
			args: { navigation: (next.navigation as never) ?? [] }
		});
	}
	if (site.home !== next.home) {
		const home = String(next.home);
		calls.push({ name: 'setHome', args: { rkey: home.slice(home.lastIndexOf('/') + 1) } });
	}

	// Removed pages last: nothing points at them any more.
	for (const page of doc.pages) {
		if (!after.has(page.rkey)) calls.push({ name: 'removePage', args: { rkey: page.rkey } });
	}
	return calls;
}

/**
 * Runs `edit` on a draft of `doc` and returns the commands for what it changed, plus whatever
 * `edit` returned (a new page, a check). An `edit` that throws changes nothing (the error is
 * rethrown).
 */
export function editCalls<T>(
	doc: PageDocument,
	edit: (draft: DraftDoc) => T
): { calls: CommandCall[]; result: T } {
	const draft = toDraft(doc);
	const result = edit(draft);
	return { calls: diffCalls(doc, draft), result };
}
