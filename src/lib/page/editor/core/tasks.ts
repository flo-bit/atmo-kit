/**
 * The save's tasks (spec §4.3, step 3): what a migration and the editor leave in `doc.tasks` is
 * done for real here, one task at a time, on the document that is about to be written. Moved from
 * Blento's `write/tasks.ts`.
 *
 * Every task is idempotent: it changes the node in memory, and what it uploads has the same CID
 * when it is uploaded again. A task that is done leaves `tasks`, so a save that failed later only
 * repeats what is still open.
 *
 * Two kinds of failure:
 * - The source is not usable (an image that cannot be fetched, a handle that does not exist, a
 *   video over the blob limit): the node keeps its link or fallback and the save goes on.
 *   Reported in `skipped`.
 * - Something the page cannot do without failed (the PDS is unreachable, a drawing or a re-typed
 *   image could not be uploaded): the task throws, nothing is written, and the save can be
 *   repeated.
 *
 * Image URLs: `data:image/*` and `blob:` URLs (made by the editor in this browser) are read here
 * and never sent to a hook; `http(s)` URLs go only through `images.fetchExternal`.
 */
import { isSafeSvg } from '../../format/check.js';
import type { BlobRef, PageDocument, PageTask } from '../../types/records.js';
import { imageTypeOf, type Bytes, type CopyRefusal } from './blob.js';

type Data = Record<string, unknown>;
type AnyNode = Data & { id: string; children?: AnyNode[] };

/**
 * What a host's `copyOwnBlob` failure means. A video is buffered on the server, and one that makes
 * the server fail does so on every repeat, so a server failure (any 5xx) keeps the link instead of
 * stopping the save for good. Null: the error stands (an image, signed out, offline).
 */
export function copyRefusalFor(err: unknown, as: 'image' | 'video'): CopyRefusal | null {
	const status = (err as { status?: unknown } | undefined)?.status;
	return as === 'video' && typeof status === 'number' && status >= 500 ? 'failed' : null;
}

/** Everything the tasks do outside their own memory. `saveDocument` builds it from the host. */
export interface WriteIO {
	/** The DID a handle resolves to; null when it resolves to nothing. Throws when unknown. */
	resolveHandle(handle: string): Promise<string | null>;
	/** An external image (`images.fetchExternal`). Null when refused or unreachable. */
	fetchImage(url: string): Promise<Bytes | null>;
	/** Shrinks a raster image for storage and measures it. SVG and anything unreadable: as is. */
	prepareImage(image: Bytes): Promise<Bytes & { aspectRatio?: { width: number; height: number } }>;
	uploadBlob(image: Bytes): Promise<BlobRef>;
	/**
	 * Uploads a blob of the signed-in account's own repository again (server side). `image`: under
	 * an image type and a new CID (see `prepareCopy`); `video`: as it is.
	 */
	copyOwnBlob(cid: string, as: 'image' | 'video'): Promise<BlobRef | { refused: CopyRefusal }>;
	/** False: the host cannot upload; images stay links (`skipped`), drawings stop the save. */
	canUpload?: boolean;
}

export interface Skipped {
	task: PageTask;
	reason: string;
}

const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const MAX_IMAGE = 10_000_000;

/** The node with this id, at any depth. */
export function findNode(nodes: readonly AnyNode[], id: string): AnyNode | undefined {
	for (const node of nodes) {
		if (node.id === id) return node;
		const found = Array.isArray(node.children) ? findNode(node.children, id) : undefined;
		if (found) return found;
	}
	return undefined;
}

export const sectionsOf = (page: unknown): AnyNode[] => {
	const sections = obj(page).sections;
	return Array.isArray(sections) ? (sections as AnyNode[]) : [];
};

function getAt(root: Data, path: string): unknown {
	return path.split('.').reduce<unknown>((value, key) => obj(value)[key], root);
}

function setAt(root: Data, path: string, value: unknown): void {
	const keys = path.split('.');
	const last = keys.pop()!;
	const parent = keys.reduce<Data>((at, key) => {
		if (!at[key] || typeof at[key] !== 'object') at[key] = {};
		return at[key] as Data;
	}, root);
	if (value === undefined) delete parent[last];
	else parent[last] = value;
}

const compact = <T extends Data>(value: T): T => {
	for (const key of Object.keys(value)) if (value[key] === undefined) delete value[key];
	return value;
};

/** A `data:image/…` URL as bytes, or null when it is not one the format accepts. */
export function decodeDataImage(url: string): Bytes | null {
	const match = /^data:(image\/(?:png|jpeg|gif|webp|svg\+xml))((?:;[^,]*)?),(.*)$/is.exec(url);
	if (!match) return null;
	const mimeType = match[1].toLowerCase();
	try {
		let bytes: Uint8Array;
		if (/;base64$/i.test(match[2])) {
			const binary = atob(match[3].replace(/\s/g, ''));
			bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
		} else {
			bytes = new TextEncoder().encode(decodeURIComponent(match[3]));
		}
		return bytes.length > 0 && bytes.length <= MAX_IMAGE ? { bytes, mimeType } : null;
	} catch {
		return null;
	}
}

/**
 * A `blob:` URL the editor made in this browser (a dropped file), as bytes. The type comes from
 * the bytes: a raster image, or an SVG. Null for anything else or a URL that no longer resolves.
 */
export async function readBlobUrl(url: string): Promise<Bytes | null> {
	if (!/^blob:/i.test(url)) return null;
	try {
		const response = await fetch(url);
		const bytes = new Uint8Array(await response.arrayBuffer());
		if (bytes.length === 0 || bytes.length > MAX_IMAGE) return null;
		const raster = imageTypeOf(bytes);
		if (raster) return { bytes, mimeType: raster };
		const text = new TextDecoder().decode(bytes);
		return /<svg[\s>]/i.test(text) ? { bytes, mimeType: 'image/svg+xml' } : null;
	} catch {
		return null;
	}
}

/** The node falls back to its plain form: the link or text it already is, without the image. */
function withoutImage(node: AnyNode): void {
	if (obj(node.presentation).$type === 'page.atmo.presentation#image') delete node.presentation;
}

/** The node falls back to its `fallback`: a link when it has one, else text. */
function toFallback(node: AnyNode): void {
	const fallback = obj(node.fallback);
	const title =
		(typeof fallback.title === 'string' && fallback.title) ||
		(typeof node.label === 'string' && node.label) ||
		'Unavailable';
	for (const key of [
		'inputs',
		'generatedChildren',
		'children',
		'layout',
		'preset',
		'presentation'
	]) {
		delete node[key];
	}
	node.kind = 'leaf';
	if (typeof fallback.uri === 'string') {
		node.content = { $type: 'page.atmo.content#link', uri: fallback.uri, title };
		delete node.fallback;
	} else {
		node.content = { $type: 'page.atmo.content#text', text: title };
	}
}

type Task<K extends PageTask['kind']> = Extract<PageTask, { kind: K }>;
type Outcome = void | string;

const tasks: {
	[K in PageTask['kind']]: (
		task: Task<K>,
		node: AnyNode,
		io: WriteIO,
		did: string
	) => Promise<Outcome>;
} = {
	async resolveHandle(task, node, io) {
		const match = /^at:\/\/([^/]+)(\/.*)?$/.exec(task.uri);
		const current = getAt(node, task.field);
		// Already a DID (an earlier run), or the field holds something else by now.
		if (!match || current !== task.uri) return;
		const did = match[1].startsWith('did:') ? match[1] : await io.resolveHandle(match[1]);
		if (!did || !/^did:[a-z]+:[A-Za-z0-9._:%-]+$/.test(did)) {
			toFallback(node);
			return `the handle ${match[1]} does not resolve`;
		}
		setAt(node, task.field, `at://${did}${match[2] ?? ''}`);
	},

	async uploadImage(task, node, io, did) {
		if (obj(getAt(node, task.field)).image) return;
		const local = /^(data|blob):/i.test(task.url);
		const source = !local
			? await io.fetchImage(task.url)
			: /^data:/i.test(task.url)
				? decodeDataImage(task.url)
				: await readBlobUrl(task.url);
		const svg = source?.mimeType === 'image/svg+xml';
		if (
			!source ||
			io.canUpload === false ||
			!source.mimeType.startsWith('image/') ||
			source.bytes.length > MAX_IMAGE ||
			(svg && !isSafeSvg(new TextDecoder().decode(source.bytes)))
		) {
			if (task.field === 'content.image') withoutImage(node);
			// A local file that pointed at itself has nothing left to show: text, not a dead link.
			if (local && obj(node.content).uri === task.url) {
				node.content = { $type: 'page.atmo.content#text', text: task.alt || 'Image' };
			}
			return 'the image could not be fetched';
		}
		const prepared = svg ? source : await io.prepareImage(source);
		const blob = await io.uploadBlob(prepared);
		const image = compact({
			image: blob,
			alt: task.alt,
			aspectRatio: task.field === 'content.image' ? obj(prepared).aspectRatio : undefined
		});
		const content = obj(node.content);
		// An image that had no link of its own (it pointed at itself, or at the stand-in profile
		// link of media picked from a post) is a plain image once it is stored.
		const own = content.uri === task.url || content.uri === `https://bsky.app/profile/${did}`;
		if (task.field === 'content.image' && own && !content.title) {
			node.content = { $type: 'page.atmo.content#image', ...image };
			withoutImage(node);
		} else {
			setAt(node, task.field, image);
		}
	},

	async reuploadBlob(task, node, io) {
		const result = await io.copyOwnBlob(task.cid, 'image');
		if ('refused' in result) {
			if (task.field === 'content.image') withoutImage(node);
			return `the stored file is not a usable image (${result.refused})`;
		}
		const image = compact({ image: result, alt: task.alt, aspectRatio: task.aspectRatio });
		if (task.field === 'content') {
			node.content = { $type: 'page.atmo.content#image', ...image };
		} else {
			if (task.field === 'content.icon') delete (image as Data).aspectRatio;
			setAt(node, task.field, image);
		}
	},

	async reuploadIcon() {
		// Done on the site record, in `runTasks`.
	},

	async uploadDrawing(task, node, io) {
		if (!isSafeSvg(task.svg)) throw new WriteError('task', 'A drawing could not be read.');
		if (io.canUpload === false) {
			throw new WriteError('task', 'This app cannot upload the drawing on this page.');
		}
		const blob = await io.uploadBlob({
			bytes: new TextEncoder().encode(task.svg),
			mimeType: 'image/svg+xml'
		});
		// The node already holds the reference computed for these bytes; a PDS that answers with
		// another one is right about what it stored.
		const stored = obj(getAt(node, task.field));
		if (JSON.stringify(stored) !== JSON.stringify(blob)) setAt(node, task.field, blob);
	},

	async copyVideo(task, node, io, did) {
		// Only the owner's own videos are ever copied into their repository.
		if (task.did !== did) return "another account's video";
		const result = await io.copyOwnBlob(task.cid, 'video');
		if ('refused' in result) return `the video could not be copied (${result.refused})`;
		const link = obj(node.content);
		node.fallback ??= compact({
			title: (typeof link.title === 'string' && link.title) || 'Video on Bluesky',
			uri: typeof link.uri === 'string' ? link.uri : undefined
		});
		node.content = { $type: 'page.atmo.card#video', video: result };
		delete node.presentation;
	}
};

/** Every task in `doc.tasks`, in this order. Done tasks leave `tasks`. */
export const TASK_ORDER: PageTask['kind'][] = [
	'resolveHandle',
	'uploadImage',
	'reuploadBlob',
	'reuploadIcon',
	'uploadDrawing',
	'copyVideo'
];

/**
 * Why the save pipeline stopped. `saveDocument` turns it into a `SaveError`.
 * `invalid`: the records were refused; `conflict`: the repository changed meanwhile.
 */
export class WriteError extends Error {
	constructor(
		public kind: 'task' | 'invalid' | 'conflict' | 'write',
		message: string,
		public details: string[] = [],
		/** For a conflict: the record whose swap failed. */
		public record?: { collection: string; rkey: string }
	) {
		super(message);
		this.name = 'WriteError';
	}
}

/** The site icon, stored with a non-image type: uploaded again unless one was set meanwhile. */
async function reuploadIcon(
	task: Task<'reuploadIcon'>,
	doc: PageDocument,
	io: WriteIO
): Promise<Outcome> {
	const site = doc.site.value as unknown as Data;
	if (obj(site.icon).image) return;
	const result = await io.copyOwnBlob(task.cid, 'image');
	if ('refused' in result) return `the site icon is not a usable image (${result.refused})`;
	site.icon = { image: result };
}

/**
 * Runs every task of `doc.tasks` on `doc` (mutated in place), in `TASK_ORDER`. A task's `page` is
 * the page's `key ?? rkey`. Returns the tasks whose source was unusable.
 */
export async function runTasks(
	doc: PageDocument,
	io: WriteIO,
	onstep?: (kind: PageTask['kind']) => void
): Promise<Skipped[]> {
	const skipped: Skipped[] = [];
	for (const kind of TASK_ORDER) {
		for (const task of doc.tasks.filter((entry) => entry.kind === kind)) {
			if (task.kind === 'reuploadIcon') {
				onstep?.(kind);
				const reason = await reuploadIcon(task, doc, io);
				if (reason) skipped.push({ task, reason });
				doc.tasks = doc.tasks.filter((entry) => entry !== task);
				continue;
			}
			const page = doc.pages.find((entry) => (entry.key ?? entry.rkey) === task.page);
			const node = page && findNode(sectionsOf(page.value), task.node);
			// A task for a node that is gone (removed in the editor) has nothing to do.
			if (node) {
				onstep?.(kind);
				const reason = await (
					tasks[kind] as (t: PageTask, n: AnyNode, io: WriteIO, did: string) => Promise<Outcome>
				)(task, node, io, doc.did);
				if (reason) skipped.push({ task, reason });
			}
			doc.tasks = doc.tasks.filter((entry) => entry !== task);
		}
	}
	return skipped;
}
