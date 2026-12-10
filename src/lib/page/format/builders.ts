/**
 * Node builders and value helpers: the shapes Blento's `migrate()` and the editor write, for any
 * editor or card type that creates nodes of its own. Pure and deterministic.
 */
import type { GenericUri, Nsid } from '@atcute/lexicons';
import type { BlobRef, PageNode } from '../types/records.js';

type Data = Record<string, unknown>;

const BSKY_APPVIEW = 'https://public.api.bsky.app';
/** The `tools.atmo` XRPC service (decision 55). */
export const TOOLS_ATMO = 'https://api.atmo.tools';
/** The lexicon's `maxSize` for `page.atmo.defs#image`. */
const IMAGE_MAX_BYTES = 10_000_000;

const str = (value: unknown): string | undefined =>
	typeof value === 'string' && value.trim() !== '' ? value : undefined;
const int = (value: unknown): number | undefined =>
	typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : undefined;

/** Drops undefined properties so output is stable and free of empty keys. */
function compact<T extends Data>(object: T): T {
	for (const key of Object.keys(object)) if (object[key] === undefined) delete object[key];
	return object;
}

/** At most `graphemes` code points, the last one replaced by `…` when cut. */
export function truncate(value: string | undefined, graphemes: number): string | undefined {
	if (value === undefined) return undefined;
	const chars = Array.from(value);
	return chars.length > graphemes ? chars.slice(0, graphemes - 1).join('') + '…' : value;
}

// ---------------------------------------------------------------------------------------------
// Links

/**
 * The schemes a stored link, embed or fallback may hold. `data:text/vcard` is allowed only on a
 * link (a contact card). See "Safe link schemes" in `docs/page.md`.
 */
const LINK_SCHEMES = new Set(['https:', 'http:', 'mailto:', 'tel:']);

/**
 * An absolute `https:`, `http:`, `mailto:` or `tel:` URI that passes Lexicon `uri` validation, or
 * undefined. A bare `example.com/…` becomes `https://example.com/…`. Every other scheme
 * (`javascript:`, `data:`, `file:`, app schemes, …) is undefined.
 */
export function toUri(value: unknown): string | undefined {
	let text = str(value)?.trim();
	if (!text) return undefined;
	if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) {
		if (!/^[^\s/]+\.[^\s/]+/.test(text)) return undefined;
		text = `https://${text}`;
	}
	try {
		const url = new URL(text);
		if (!LINK_SCHEMES.has(url.protocol)) return undefined;
		if (/^https?:$/.test(url.protocol) && !url.hostname.includes('.')) return undefined;
		return /\s/.test(text) || text.length > 8000 ? url.href : text;
	} catch {
		return undefined;
	}
}

/** Schemes that never become a stored link, whatever card holds them. */
const BLOCKED_SCHEMES = new Set([
	'javascript',
	'data',
	'vbscript',
	'file',
	'blob',
	'view-source',
	'jar',
	'intent',
	'feed',
	'about',
	'filesystem'
]);

/**
 * An app link that is plain `scheme://host/rest`: a lowercase letter scheme, a host of letters,
 * digits, `.`, `_` and `-`, and a path, query or fragment of URL characters without another
 * scheme (`…javascript:`) or percent-encoding of one.
 */
const APP_LINK = /^([a-z][a-z0-9+.-]{0,31}):\/\/[a-z0-9._-]+(?:[/?#][\w\-./?#=&~+,@!$'()*;%]*)?$/i;

/**
 * A link's URI with an app scheme (`bitchat://geohash/…`, `steam://run/1`), or undefined. Stored
 * only on `content#link`, so the card keeps what its author entered; renderers show it as text
 * and never navigate to it. An allowlist: only `scheme://host/…` with nothing but URL characters,
 * never a nested scheme, and never `javascript`, `data`, `vbscript`, `file`, `blob`,
 * `view-source`, `jar`, `intent`, `feed`, `about` or `filesystem`.
 */
export function appLinkUri(value: unknown): string | undefined {
	if (typeof value !== 'string' || value.length > 2000) return undefined;
	const match = APP_LINK.exec(value);
	const scheme = match?.[1].toLowerCase();
	if (!scheme || BLOCKED_SCHEMES.has(scheme) || LINK_SCHEMES.has(`${scheme}:`)) return undefined;
	// No second scheme anywhere after the first, plain or percent-encoded.
	const rest = value.slice(match![1].length + 3);
	let decoded: string;
	try {
		decoded = decodeURIComponent(rest);
	} catch {
		return undefined;
	}
	if (/[a-z][a-z0-9+.-]*:/i.test(decoded)) return undefined;
	return value;
}

/** An `https:` or `http:` URL, or undefined. */
export const webUrl = (value: unknown): string | undefined => {
	const uri = toUri(value);
	return uri && /^https?:/i.test(uri) ? uri : undefined;
};

const DATA_IMAGE = /^data:image\/(png|jpeg|gif|webp|svg\+xml)(;[^,]*)?,\S/i;

/**
 * A URL a write step may turn into an image blob (an `uploadImage` task), or undefined: `http(s)`
 * or a non-empty `data:image/(png|jpeg|gif|webp|svg+xml)` URL.
 */
export function imageSource(value: unknown): string | undefined {
	const text = str(value)?.trim();
	if (text && /^data:/i.test(text)) return DATA_IMAGE.test(text) ? text : undefined;
	return webUrl(text);
}

// ---------------------------------------------------------------------------------------------
// Blobs and values

export function isBlob(value: unknown): value is BlobRef {
	const blob = value as BlobRef | undefined;
	return (
		blob?.$type === 'blob' &&
		typeof blob.ref?.$link === 'string' &&
		typeof blob.mimeType === 'string' &&
		typeof blob.size === 'number'
	);
}

/** A blob `page.atmo.defs#image` accepts: an `image/*` type, at most 10 MB. */
export const isImageBlob = (value: unknown): value is BlobRef =>
	isBlob(value) && value.mimeType.startsWith('image/') && value.size <= IMAGE_MAX_BYTES;

export function aspectRatio(value: unknown): { width: number; height: number } | undefined {
	const ratio = value as { width?: unknown; height?: unknown } | undefined;
	const width = int(ratio?.width);
	const height = int(ratio?.height);
	return width && height && width > 0 && height > 0 ? { width, height } : undefined;
}

/** An ISO 8601 datetime, or undefined. */
export function datetime(value: unknown): string | undefined {
	const text = str(value);
	if (!text) return undefined;
	const time = Date.parse(text);
	return Number.isNaN(time) ? undefined : new Date(time).toISOString();
}

// ---------------------------------------------------------------------------------------------
// Nodes

/** The parts of a node a builder fills in; the caller adds `id` (see `freeId`). */
export type NodeParts = Pick<
	PageNode,
	'content' | 'presentation' | 'fallback' | 'inputs' | 'generatedChildren' | 'children' | 'layout'
> & { style?: PageNode['style']; preset?: string; kind?: 'container' };

/** `limit`: as many records as the card reads (one `listRecords` page of up to 100). */
export const repoRecords = (collection: string, limit?: number, name = 'main') => ({
	name,
	source: compact({
		$type: 'page.atmo.source#repoRecords' as const,
		collection: collection as Nsid,
		limit
	})
});

/** A context value: the page owner's DID (`page.atmo.source#ownerDid`). */
export const OWNER = { $type: 'page.atmo.source#ownerDid' };

/** A public XRPC query, at the Bluesky AppView unless another origin is given. */
export const query = (method: string, params: Data, origin = BSKY_APPVIEW, name = 'main') => ({
	name,
	source: {
		$type: 'page.atmo.source#query' as const,
		target: { $type: 'page.atmo.source#endpoint' as const, uri: origin as GenericUri },
		method: method as Nsid,
		params: compact(params)
	}
});

export const authorFeed = (actor: unknown, limit: number, filter = 'posts_no_replies') =>
	query('app.bsky.feed.getAuthorFeed', { actor, filter, limit });

/**
 * A list section: one input turned into generated children (decision 55: plain lists with an
 * item rendering hint, no per-card view types).
 */
export function listNode(
	input: ReturnType<typeof query> | ReturnType<typeof repoRecords>,
	binding: Data,
	maxItems?: number,
	fallbackNode?: PageNode['fallback']
): NodeParts {
	return {
		kind: 'container',
		preset: 'list',
		layout: { $type: 'page.atmo.layout#flow' },
		inputs: [input as PageNode['inputs'] extends (infer T)[] | undefined ? T : never],
		generatedChildren: compact({
			input: input.name,
			binding: compact(binding),
			maxItems
		}) as PageNode['generatedChildren'],
		fallback: fallbackNode
	};
}

/** `page.atmo.binding#items`: an array at `path` of a query's output. */
export const itemsBinding = (path: string, view?: string) => ({
	$type: 'page.atmo.binding#items' as const,
	path,
	view
});

/** `page.atmo.binding#records`: one item per record of a `#repoRecords` input. */
export const recordsBinding = (view?: string) => ({
	$type: 'page.atmo.binding#records' as const,
	view
});

/** One object from an input, for example a profile returned by a `tools.atmo` query. */
export const viewNode = (
	input: ReturnType<typeof query>,
	fallbackNode?: PageNode['fallback']
): NodeParts => ({
	content: { $type: 'page.atmo.content#view', input: input.name },
	inputs: [input as never],
	fallback: fallbackNode
});

/** The newest record of a collection in the page owner's repository. */
export const latestRecord = (
	collection: string,
	fallbackNode?: PageNode['fallback']
): NodeParts => ({
	content: {
		$type: 'page.atmo.content#recordRef',
		context: { $type: 'page.atmo.source#latestRecord', collection: collection as Nsid }
	},
	fallback: fallbackNode
});

/** A fallback: a title, plus a link when `uriValue` is a safe one (`toUri`). */
export const fallback = (title: string, uriValue?: unknown): PageNode['fallback'] =>
	compact({ title, uri: toUri(uriValue) as GenericUri | undefined });

/** `presentation#icon.platform`'s known values. */
export const ICON_PLATFORMS: ReadonlySet<string> = new Set(
	`bluesky instagram youtube twitch discord linkedin github x tiktok mastodon tangled facebook kofi
telegram mail threads spotify reddit signal patreon pinterest soundcloud germ`.split(/\s+/)
);

/** `nodeStyle.textSize` values for a text card's sizes 0–5. */
export const TEXT_SIZES = ['lg', 'xl', '2xl', '3xl', '4xl', '5xl'];
/** `nodeStyle.textSize` values for a section heading's sizes 0–3. */
export const HEADING_SIZES = ['lg', '2xl', '4xl', '5xl'];

// ---------------------------------------------------------------------------------------------
// Ids

function everyId(nodes: unknown, out = new Set<string>()): Set<string> {
	if (!Array.isArray(nodes)) return out;
	for (const node of nodes as { id?: unknown; children?: unknown }[]) {
		if (typeof node?.id === 'string') out.add(node.id);
		everyId(node?.children, out);
	}
	return out;
}

/** `base`, or `base-2`, `base-3`, …: the first node id the page does not use yet. */
export function freeId(page: { sections?: unknown }, base: string): string {
	const taken = everyId(page.sections);
	if (!taken.has(base)) return base;
	for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}
