/**
 * The editor's document (spec §4.1): `PageDocument` is the records, plus the pending tasks and the
 * pages deleted in this session. Nothing derived. These helpers read it; commands (`commands.ts`)
 * change it, always into a new object (structural sharing: untouched pages and nodes are the same
 * objects as before).
 */
import type { PageDocument, PageNode, PageTask, StoredPage } from '../../types/records.js';

type Data = Record<string, unknown>;

export const SITE = 'page.atmo.site';
export const PAGE = 'page.atmo.page';

const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});

/** Where a node is: its page, its parent (undefined for a section), its index, and its path. */
export interface NodeLocation {
	page: StoredPage;
	node: PageNode;
	parent?: PageNode;
	index: number;
	/** Indexes from `sections` down to the node. */
	path: number[];
}

export const sectionsOf = (page: { value: { sections?: unknown } }): PageNode[] =>
	Array.isArray(page.value.sections) ? (page.value.sections as PageNode[]) : [];

export const childrenOf = (node: PageNode): PageNode[] =>
	Array.isArray(node.children) ? (node.children as PageNode[]) : [];

export function pageOf(doc: PageDocument, rkey: string): StoredPage | undefined {
	return doc.pages.find((page) => page.rkey === rkey);
}

/** The name tasks use for a page (`StoredPage.key ?? rkey`). */
export const taskKey = (page: StoredPage) => page.key ?? page.rkey;

/** Finds a node by id on one page, at any depth. */
export function locate(doc: PageDocument, rkey: string, id: string): NodeLocation | undefined {
	const page = pageOf(doc, rkey);
	if (!page) return undefined;
	const walk = (
		nodes: PageNode[],
		parent: PageNode | undefined,
		path: number[]
	): NodeLocation | undefined => {
		for (let index = 0; index < nodes.length; index++) {
			const node = nodes[index];
			if (node.id === id) return { page, node, parent, index, path: [...path, index] };
			const found = walk(childrenOf(node), node, [...path, index]);
			if (found) return found;
		}
		return undefined;
	};
	return walk(sectionsOf(page), undefined, []);
}

/** Every node id on a page. */
export function everyId(nodes: readonly PageNode[], out = new Set<string>()): Set<string> {
	for (const node of nodes) {
		out.add(node.id);
		everyId(childrenOf(node), out);
	}
	return out;
}

/** Every node id in this subtree, the node itself included. */
export const subtreeIds = (node: PageNode) => everyId([node]);

/** The tasks of these nodes on this page. */
export function tasksOf(doc: PageDocument, page: StoredPage, ids: Set<string>): PageTask[] {
	const key = taskKey(page);
	return doc.tasks.filter((task) => task.page === key && ids.has(task.node));
}

/**
 * A copy of `page` with the node at `path` replaced by `update(node)` (or removed when it returns
 * null). Only the nodes on the path are new objects.
 */
export function updateAt(
	page: StoredPage,
	path: number[],
	update: (node: PageNode) => PageNode | null
): StoredPage {
	const rebuild = (nodes: PageNode[], depth: number): PageNode[] => {
		const index = path[depth];
		const out = [...nodes];
		if (depth === path.length - 1) {
			const next = update(nodes[index]);
			if (next) out[index] = next;
			else out.splice(index, 1);
			return out;
		}
		const parent = nodes[index];
		out[index] = { ...parent, children: rebuild(childrenOf(parent), depth + 1) } as PageNode;
		return out;
	};
	return { ...page, value: { ...page.value, sections: rebuild(sectionsOf(page), 0) } };
}

/** A copy of `page` with `children` of the node at `path` (or the sections, for `[]`) replaced. */
export function setChildrenAt(
	page: StoredPage,
	path: number[],
	update: (children: PageNode[]) => PageNode[]
): StoredPage {
	if (!path.length) {
		return { ...page, value: { ...page.value, sections: update(sectionsOf(page)) } };
	}
	return updateAt(
		page,
		path,
		(node) => ({ ...node, children: update(childrenOf(node)) }) as PageNode
	);
}

/** A copy of `doc` with `page` swapped in (by rkey). */
export function withPage(doc: PageDocument, page: StoredPage): PageDocument {
	return { ...doc, pages: doc.pages.map((entry) => (entry.rkey === page.rkey ? page : entry)) };
}

/** Deep copy through JSON: what commands put into the document is plain data, never shared. */
export const plain = <T>(value: T): T =>
	value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);

/** Whether `value` holds a key at all (an own, defined property). */
export const has = (value: unknown, key: string) => obj(value)[key] !== undefined;
