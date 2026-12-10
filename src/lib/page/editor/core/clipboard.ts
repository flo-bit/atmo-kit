/**
 * Selection helpers and the clipboard (spec §4.2).
 *
 * - **Copy:** the selected nodes as `application/x-page-atmo+json` (a `ClipboardPayload`), plus
 *   `text/plain` (titles, texts and links) and `text/html` (the same as a list of links) for other
 *   apps.
 * - **Paste:** nodes get new ids, free on the target page. Blobs of another repository can't be
 *   used here (a record may only point at its own repository's blobs): with `fetchExternal` they
 *   become `uploadImage` tasks; without it the image is dropped and the node keeps its link.
 *   Pending tasks travel with their nodes.
 * - **URLs and files** (a pasted link, a dropped image) go through the card registry's
 *   `fromUrl`/`fromFile`, then `newCardNode`.
 *
 * Pure: the result is a list of commands the editor runs as one history entry.
 */
import type { CardRegistry } from '../../types/card.js';
import type { BlobRef, PageDocument, PageNode, PageTask } from '../../types/records.js';
import { isSafeUri } from '../../format/check.js';
import {
	coreCardForNew,
	coreCardTypes,
	type CardSettings,
	type CoreCardType
} from '../../cards/pure/cards.js';
import { newCardNode } from '../../cards/pure/node.js';
import { childrenOf, everyId, locate, pageOf, plain, sectionsOf, taskKey, tasksOf } from './doc.js';
import type { ClipboardPayload, CommandCall, PageClipboardMime, Selection } from './types.js';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const str = (value: unknown) => (typeof value === 'string' && value.trim() ? value : undefined);

export const CLIPBOARD_MIME: PageClipboardMime = 'application/x-page-atmo+json';

// ---------------------------------------------------------------------------------------------
// Selection

/** The selected nodes that still exist, in page order (sections first, then depth first). */
export function selectedNodes(doc: PageDocument, selection: Selection | null): PageNode[] {
	if (!selection) return [];
	const page = pageOf(doc, selection.page);
	if (!page) return [];
	const wanted = new Set(selection.nodes);
	const out: PageNode[] = [];
	const walk = (nodes: PageNode[]) => {
		for (const node of nodes) {
			if (wanted.has(node.id)) out.push(node);
			// A selected container carries its children; they are not listed again.
			else walk(childrenOf(node));
		}
	};
	walk(sectionsOf(page));
	return out;
}

/** A selection of one node, or toggling one in or out (shift/cmd-click). */
export function selectNode(
	selection: Selection | null,
	page: string,
	node: string,
	mode: 'replace' | 'toggle' | 'add' = 'replace'
): Selection {
	if (mode === 'replace' || !selection || selection.page !== page) {
		return { page, nodes: [node], focus: { node } };
	}
	const has = selection.nodes.includes(node);
	if (mode === 'toggle' && has) {
		const nodes = selection.nodes.filter((id) => id !== node);
		const focus = selection.focus?.node === node ? undefined : selection.focus;
		return { page, nodes, ...(focus ? { focus } : {}) };
	}
	return { page, nodes: has ? selection.nodes : [...selection.nodes, node], focus: { node } };
}

/** Every node of a section or the page (select all). */
export function selectAll(doc: PageDocument, page: string, within?: string): Selection | null {
	const stored = pageOf(doc, page);
	if (!stored) return null;
	const nodes = within
		? childrenOf(locate(doc, page, within)?.node ?? ({ id: '' } as PageNode))
		: sectionsOf(stored);
	return { page, nodes: nodes.map((node) => node.id) };
}

/** Commands that remove the selection (delete/backspace), deepest first. */
export function removeSelection(doc: PageDocument, selection: Selection | null): CommandCall[] {
	return selectedNodes(doc, selection)
		.reverse()
		.map((node) => ({ name: 'removeNode', args: { page: selection!.page, node: node.id } }));
}

// ---------------------------------------------------------------------------------------------
// Copy

/** What a node says in plain text and as a link, for other apps. */
function textOf(node: PageNode): { text?: string; href?: string } {
	const content = obj(node.content);
	const fallback = obj(node.fallback);
	const href = [content.uri, fallback.uri].find(
		(uri): uri is string => typeof uri === 'string' && isSafeUri(uri) && /^https?:/i.test(uri)
	);
	const text =
		str(content.title) ??
		str(content.text) ??
		str(content.name) ??
		str(node.label) ??
		str(fallback.title) ??
		href;
	return { text, href };
}

const escape = (value: string) =>
	value.replace(
		/[&<>"']/g,
		(char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!
	);

export interface ClipboardData {
	[CLIPBOARD_MIME]: string;
	'text/plain': string;
	'text/html': string;
}

/** The selection as clipboard data: the nodes with their pending tasks, plus text and HTML. */
export function copySelection(
	doc: PageDocument,
	selection: Selection | null
): ClipboardData | null {
	const nodes = selectedNodes(doc, selection);
	if (!nodes.length) return null;
	const page = pageOf(doc, selection!.page)!;
	const ids = new Set<string>();
	for (const node of nodes) for (const id of everyId([node])) ids.add(id);
	const tasks = tasksOf(doc, page, ids);
	const payload: ClipboardPayload = {
		$type: 'page.atmo.clipboard',
		did: doc.did,
		nodes: plain(nodes),
		...(tasks.length ? { tasks: plain(tasks) } : {})
	};
	const flat: PageNode[] = [];
	const walk = (list: PageNode[]) => {
		for (const node of list) {
			flat.push(node);
			walk(childrenOf(node));
		}
	};
	walk(nodes);
	const lines = flat.map(textOf).filter((entry) => entry.text);
	return {
		[CLIPBOARD_MIME]: JSON.stringify(payload),
		'text/plain': lines.map((entry) => entry.text).join('\n'),
		'text/html': `<ul>${lines
			.map((entry) =>
				entry.href
					? `<li><a href="${escape(entry.href)}">${escape(entry.text!)}</a></li>`
					: `<li>${escape(entry.text!)}</li>`
			)
			.join('')}</ul>`
	};
}

/** A payload read back from clipboard text; null for anything that is not one. */
export function readClipboard(text: string | null | undefined): ClipboardPayload | null {
	if (!text) return null;
	try {
		const value = JSON.parse(text) as ClipboardPayload;
		if (
			value?.$type !== 'page.atmo.clipboard' ||
			typeof value.did !== 'string' ||
			!Array.isArray(value.nodes) ||
			value.nodes.some((node) => typeof obj(node).id !== 'string')
		) {
			return null;
		}
		return value;
	} catch {
		return null;
	}
}

// ---------------------------------------------------------------------------------------------
// Paste

export interface PasteTarget {
	page: string;
	/** The container to paste into; absent: new top-level sections. */
	parent?: string;
	/** Position among the parent's children. Default: last. */
	index?: number;
}

export interface PasteOptions {
	/**
	 * Whether `images.fetchExternal` exists: blobs of another repository become `uploadImage`
	 * tasks from their `blobUrl`. Absent or false: the image is dropped and the node keeps its link.
	 */
	canFetchExternal?: boolean;
	/** URL of another repository's blob, for the `uploadImage` task (`images.blobUrl`). */
	blobUrl?(did: string, blob: BlobRef): string;
}

/** The next free id for `base` that is in neither set. */
function nextId(base: string, taken: Set<string>): string {
	const stem = base.replace(/-\d+$/, '') || 'node';
	if (!taken.has(base)) return base;
	for (let n = 2; ; n++) if (!taken.has(`${stem}-${n}`)) return `${stem}-${n}`;
}

const isBlobRef = (value: unknown): value is BlobRef => {
	const blob = obj(value);
	return blob.$type === 'blob' && typeof obj(blob.ref).$link === 'string';
};

/**
 * Blobs a node holds, by dotted path from the node (`content.image.image`, `content.video`). Only
 * the image fields a task can refill are listed with a `field`; others (videos) are dropped.
 */
function blobsIn(node: PageNode): { path: string; blob: BlobRef }[] {
	const out: { path: string; blob: BlobRef }[] = [];
	const walk = (value: unknown, path: string) => {
		if (isBlobRef(value)) {
			out.push({ path, blob: value });
			return;
		}
		if (!value || typeof value !== 'object' || Array.isArray(value)) return;
		for (const [key, inner] of Object.entries(value as Data)) {
			if (key === 'children') continue;
			walk(inner, path ? `${path}.${key}` : key);
		}
	};
	walk(node, '');
	return out;
}

function deleteAt(root: Data, path: string) {
	const keys = path.split('.');
	const last = keys.pop()!;
	const parent = keys.reduce<Data | undefined>((at, key) => obj(at?.[key]) as Data, root);
	if (parent) delete parent[last];
}

/**
 * Commands that paste a payload at `target`: new ids for every node (and in their tasks), blobs of
 * another repository turned into tasks or dropped. `skipped` lists what was simplified.
 */
export function pasteNodes(
	doc: PageDocument,
	payload: ClipboardPayload,
	target: PasteTarget,
	options: PasteOptions = {}
): { calls: CommandCall[]; ids: string[]; skipped: string[] } {
	const page = pageOf(doc, target.page);
	if (!page) return { calls: [], ids: [], skipped: ['The page is gone.'] };
	if (target.parent !== undefined && !locate(doc, target.page, target.parent)) {
		return { calls: [], ids: [], skipped: ['The section is gone.'] };
	}
	const taken = everyId(sectionsOf(page));
	const calls: CommandCall[] = [];
	const ids: string[] = [];
	const skipped: string[] = [];
	const foreign = payload.did !== doc.did;
	const key = taskKey(page);
	let index = target.index;

	for (const source of payload.nodes) {
		const node = plain(source);
		const renamed = new Map<string, string>();
		const rename = (current: PageNode) => {
			const id = nextId(current.id, taken);
			taken.add(id);
			renamed.set(current.id, id);
			current.id = id;
			for (const child of childrenOf(current)) rename(child);
		};
		rename(node);

		const tasks: PageTask[] = [];
		// Pending tasks of these nodes come along, with the new ids. A task of another account
		// (a video to copy from its repository) cannot.
		for (const task of payload.tasks ?? []) {
			const id = renamed.get(task.node);
			if (!id) continue;
			if (task.kind === 'copyVideo' || task.kind === 'reuploadBlob') {
				if (foreign) {
					skipped.push(`a file of another account on ${id}`);
					continue;
				}
			}
			tasks.push({ ...plain(task), page: key, node: id } as PageTask);
		}

		if (foreign) {
			const visit = (current: PageNode) => {
				for (const { path, blob } of blobsIn(current)) {
					const imageField = /(^|\.)image$/.test(path) && path.startsWith('content');
					const holder = path.replace(/\.image$/, '');
					// A `defs#image` holder (`content.image`, `content.icon`) goes with its blob.
					deleteAt(
						current as unknown as Data,
						holder !== path && holder !== 'content' ? holder : path
					);
					if (imageField && options.canFetchExternal && options.blobUrl) {
						// `content.image.image` → task on `content.image`; `content.image` (image content) → `content`.
						const field = path === 'content.image' ? 'content' : holder;
						tasks.push({
							kind: 'uploadImage',
							page: key,
							node: current.id,
							field: field === 'content' ? 'content.image' : field,
							url: options.blobUrl(payload.did, blob)
						} as PageTask);
						if (field === 'content') {
							current.content = {
								$type: 'page.atmo.content#link',
								uri: options.blobUrl(payload.did, blob)
							} as PageNode['content'];
							current.presentation = {
								$type: 'page.atmo.presentation#image'
							} as PageNode['presentation'];
						}
					} else {
						skipped.push(`an image of another account on ${current.id}`);
						if (
							path === 'content.image.image' &&
							obj(current.presentation).$type === 'page.atmo.presentation#image'
						) {
							delete current.presentation;
						}
						if (path === 'content.image' || path === 'content.video') {
							// Content that is only the blob: its fallback, or text.
							const fallback = obj(current.fallback);
							current.content = (
								typeof fallback.uri === 'string'
									? {
											$type: 'page.atmo.content#link',
											uri: fallback.uri,
											title: str(fallback.title)
										}
									: { $type: 'page.atmo.content#text', text: str(fallback.title) ?? 'Image' }
							) as PageNode['content'];
							delete current.presentation;
						}
					}
				}
				for (const child of childrenOf(current)) visit(child);
			};
			visit(node);
		}

		calls.push({
			name: 'insertNode',
			args: {
				page: target.page,
				node,
				...(target.parent !== undefined ? { parent: target.parent } : {}),
				...(index !== undefined ? { index } : {}),
				...(tasks.length ? { tasks } : {})
			}
		});
		ids.push(node.id);
		if (index !== undefined) index++;
	}
	return { calls, ids, skipped };
}

/** The highest-priority type a URL makes, among `types` (the registry's offered ones). */
export function typeForUrl(
	url: URL,
	types: readonly CoreCardType[] = coreCardTypes
): { type: CoreCardType; settings: CardSettings } | null {
	let best: { type: CoreCardType; settings: CardSettings; priority: number } | null = null;
	for (const type of types) {
		const settings = type.create?.fromUrl?.(url);
		if (!settings) continue;
		const priority = type.create?.priority ?? 0;
		if (!best || priority > best.priority) best = { type, settings, priority };
	}
	return best && { type: best.type, settings: best.settings };
}

/**
 * The command that pastes a URL as a new card at `target`, through the registry (`fromUrl`) or
 * the core pack. Null when no type takes the URL or its settings cannot be stored.
 */
export function pasteUrl(
	doc: PageDocument,
	input: string,
	target: PasteTarget & { id: string },
	registry?: Pick<CardRegistry, 'fromUrl'>
): CommandCall | null {
	let url: URL;
	try {
		url = new URL(input.trim());
	} catch {
		return null;
	}
	if (!/^https?:$/.test(url.protocol)) return null;
	const page = pageOf(doc, target.page);
	if (!page) return null;
	const found = registry?.fromUrl(url) ?? typeForUrl(url);
	if (!found) return null;
	const type =
		coreCardForNew(
			(found.type as CoreCardType).cardType ?? found.type.type,
			found.settings as CardSettings
		) ?? (found.type as CoreCardType);
	const made = newCardNode(type, found.settings as CardSettings, {
		id: target.id,
		page: taskKey(page),
		did: doc.did
	});
	if ('error' in made) return null;
	return insertCall(target, made.node, made.tasks);
}

/**
 * The command that adds a dropped or pasted file as a new card, through the registry
 * (`fromFile`). Otherwise an image file becomes an image card from `objectUrl` (a `blob:` URL the
 * caller made; the save reads it in this browser, spec §2.2).
 */
export function pasteFile(
	doc: PageDocument,
	file: { type: string; name?: string },
	objectUrl: string,
	target: PasteTarget & { id: string },
	registry?: Pick<CardRegistry, 'fromFile'>
): CommandCall | null {
	const page = pageOf(doc, target.page);
	if (!page) return null;
	const found = registry?.fromFile(file as File);
	if (found) {
		const made = newCardNode(
			found.type as unknown as CoreCardType,
			found.settings as CardSettings,
			{ id: target.id, page: taskKey(page), did: doc.did }
		);
		return 'error' in made ? null : insertCall(target, made.node, made.tasks);
	}
	if (!/^image\//.test(file.type) || !/^blob:/i.test(objectUrl)) return null;
	// An image card that points at itself until the save uploads it (`uploadImage` turns it into
	// image content); the `blob:` URL never reaches a stored record or a hook.
	const node = {
		id: target.id,
		kind: 'leaf',
		content: { $type: 'page.atmo.content#link', uri: objectUrl },
		presentation: { $type: 'page.atmo.presentation#image' }
	} as unknown as PageNode;
	const task = {
		kind: 'uploadImage',
		page: taskKey(page),
		node: target.id,
		field: 'content.image',
		url: objectUrl
	} as PageTask;
	return insertCall(target, node, [task]);
}

function insertCall(target: PasteTarget, node: PageNode, tasks: PageTask[]): CommandCall {
	return {
		name: 'insertNode',
		args: {
			page: target.page,
			node,
			...(target.parent !== undefined ? { parent: target.parent } : {}),
			...(target.index !== undefined ? { index: target.index } : {}),
			...(tasks.length ? { tasks } : {})
		}
	};
}
