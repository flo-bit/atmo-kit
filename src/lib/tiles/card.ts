import { appviewUrl, cdnUrl } from '../events/atproto-helpers.js';
import { safeHttpUrl } from '../urls.js';
import { didDocumentUrl, pdsOf, readJson } from '../social/repository.js';
import { TILE_COLLECTION, type TilePointer } from './pointer.js';

/** What a tile's card shows when no post supplies the words: the app's, or the record's own. */
export type TileCard = {
	title?: string;
	description?: string;
	/** HTTP(S) only. */
	image?: string;
	/** The tile's author. Ignored by the player unless `did` is the pointer's. */
	author?: { did: string; handle?: string };
	/** The app's moderation verdict, when it is decided with the card (e.g. on the server). */
	playable?: boolean;
	reason?: string;
	warning?: string;
};

export type TileCardOptions = {
	fetch?: typeof fetch;
	signal?: AbortSignal;
	/**
	 * Where a picture from the tile's files is loaded from. Defaults to Bluesky's image CDN
	 * (see `configureAtproto({ cdn })`), so that viewers do not contact the author's server.
	 */
	image?: (did: string, cid: string) => string | undefined;
	/** Look up the author's handle on the AppView. Defaults to true. */
	handle?: boolean;
	/** How long the whole card may take, in milliseconds. Defaults to 3000. */
	timeout?: number;
};

const CID = /^b[a-z2-7]{50,120}$/;

const getJson = (url: string, options: TileCardOptions) =>
	readJson(url, options, 'Could not load the mini-app.');

function line(value: unknown, max: number): string | undefined {
	if (typeof value !== 'string') return undefined;
	const text = value.replace(/\s+/g, ' ').trim();
	return text ? (text.length > max ? `${text.slice(0, max - 1)}…` : text) : undefined;
}

/** The blob CID of a picture among the tile's files, by its path in the manifest. */
function pictureCid(tile: Record<string, unknown>): string | undefined {
	const resources = tile.resources;
	if (!resources || typeof resources !== 'object') return undefined;
	const lists = [tile.screenshots, tile.icons].filter(Array.isArray) as unknown[][];
	for (const list of lists)
		for (const item of list) {
			const src = (item as { src?: unknown } | null)?.src;
			if (typeof src !== 'string' || src.length > 512) continue;
			const path = src.startsWith('/') ? src : `/${src.replace(/^\.\//, '')}`;
			if (!Object.hasOwn(resources, path)) continue;
			const resource = (resources as Record<string, unknown>)[path] as Record<string, unknown>;
			const blob = resource?.src as { ref?: { $link?: unknown }; mimeType?: unknown } | undefined;
			const cid = blob?.ref?.$link;
			const type = [resource?.['content-type'], blob?.mimeType].find(
				(value) => typeof value === 'string' && value.startsWith('image/')
			);
			if (typeof cid === 'string' && CID.test(cid) && type && type !== 'image/svg+xml') return cid;
		}
}

async function handleOf(did: string, options: TileCardOptions): Promise<string | undefined> {
	try {
		const profile = await getJson(
			`${appviewUrl()}/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(did)}`,
			options
		);
		return profile?.did === did && typeof profile.handle === 'string' ? profile.handle : undefined;
	} catch {
		return undefined;
	}
}

/**
 * A tile's card from its own record: the manifest's `name` and `description`, a screenshot or
 * icon, and the author's handle from the AppView. These are the author's own words.
 *
 * It contacts the author's DID directory, PDS and the AppView: call it on the server (see
 * `loadLinkEmbedData`), with a cache, so that viewers do not reach the author's server before
 * they press Play. Resolves to null when the record does not exist; throws when that could not
 * be found out.
 */
export async function loadTileCard(
	pointer: TilePointer,
	options: TileCardOptions = {}
): Promise<TileCard | null> {
	const controller = new AbortController();
	const timer = setTimeout(
		() => controller.abort(new DOMException('Timed out', 'TimeoutError')),
		options.timeout ?? 3000
	);
	const stop = () => controller.abort(options.signal?.reason);
	if (options.signal?.aborted) stop();
	options.signal?.addEventListener('abort', stop, { once: true });
	try {
		return await readTileCard(pointer, { ...options, signal: controller.signal });
	} finally {
		clearTimeout(timer);
		options.signal?.removeEventListener('abort', stop);
	}
}

async function readTileCard(
	pointer: TilePointer,
	options: TileCardOptions
): Promise<TileCard | null> {
	const documentUrl = didDocumentUrl(pointer.did);
	if (!documentUrl) return null;
	const [document, handle] = await Promise.all([
		getJson(documentUrl, options),
		options.handle === false ? undefined : handleOf(pointer.did, options)
	]);
	const pds = pdsOf(document, pointer.did);
	if (!pds) return null;
	const record = await getJson(
		`${pds}/xrpc/com.atproto.repo.getRecord?repo=${encodeURIComponent(pointer.did)}&collection=${TILE_COLLECTION}&rkey=${encodeURIComponent(pointer.rkey)}`,
		options
	);
	const value = record?.value as Record<string, unknown> | undefined;
	const tile = value?.tile as Record<string, unknown> | undefined;
	if (!tile || typeof tile !== 'object' || value?.$type !== TILE_COLLECTION) return null;
	const cid = pictureCid(tile);
	const image = cid
		? options.image
			? options.image(pointer.did, cid)
			: `${cdnUrl()}/img/feed_thumbnail/plain/${pointer.did}/${cid}@jpeg`
		: undefined;
	return {
		title: line(tile.name, 120),
		description: line(tile.description, 300),
		...(safeHttpUrl(image) ? { image: safeHttpUrl(image) } : {}),
		author: { did: pointer.did, ...(handle ? { handle } : {}) }
	};
}

/**
 * A `loadCard` for `tileLinkEmbed` that asks the app's own endpoint for the card:
 * `<endpoint>?uri=<at-URI>`, answered with a card, or with `null`, 400 or 404 for no such tile.
 * Every viewer's browser asks as soon as a card is shown (in a chat, the moment a message
 * arrives), so it must ask the app and never the tile author's servers: those could log the
 * address of everyone who saw the link. Serve the endpoint with `loadTileCard`, cached.
 */
export function tileCardFrom(endpoint: string) {
	return async (
		pointer: TilePointer,
		{ fetch: get = globalThis.fetch, signal }: { fetch?: typeof fetch; signal?: AbortSignal } = {}
	): Promise<TileCard | null> => {
		const url = `${endpoint}${endpoint.includes('?') ? '&' : '?'}uri=${encodeURIComponent(pointer.uri)}`;
		const response = await get(url, { signal, headers: { accept: 'application/json' } });
		if (response.status === 400 || response.status === 404) return null;
		if (!response.ok) throw new Error('Could not load the mini-app card.');
		const value = (await response.json()) as Record<string, unknown> | null;
		if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
		const text = (key: string) => (typeof value[key] === 'string' ? value[key] : undefined);
		const author = value.author as { did?: unknown; handle?: unknown } | undefined;
		return {
			title: text('title'),
			description: text('description'),
			image: safeHttpUrl(value.image),
			...(author && typeof author.did === 'string'
				? {
						author: {
							did: author.did,
							...(typeof author.handle === 'string' ? { handle: author.handle } : {})
						}
					}
				: {}),
			...(typeof value.playable === 'boolean' ? { playable: value.playable } : {}),
			reason: text('reason'),
			warning: text('warning')
		};
	};
}
