import { appviewUrl, cdnUrl } from '../events/atproto-helpers.js';
import { safeHttpUrl } from '../urls.js';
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
};

const MAX_BYTES = 1_000_000;
const CID = /^b[a-z2-7]{50,120}$/;

/** Only public HTTPS hosts by name: no IP literals, ports or local names. Not a full SSRF guard. */
function publicOrigin(value: unknown): string | undefined {
	const href = safeHttpUrl(value);
	if (!href) return undefined;
	const url = new URL(href);
	const host = url.hostname.toLowerCase();
	if (
		url.protocol !== 'https:' ||
		url.port ||
		!host.includes('.') ||
		/^[\d.]+$/.test(host) ||
		host.startsWith('[') ||
		/(?:^|\.)(?:localhost|local|internal|localdomain|home\.arpa)$/.test(host)
	)
		return undefined;
	return url.origin;
}

async function getJson(
	url: string,
	options: TileCardOptions
): Promise<Record<string, unknown> | null> {
	const response = await (options.fetch ?? fetch)(url, {
		signal: options.signal,
		redirect: 'error',
		headers: { accept: 'application/json' }
	});
	if (!response.ok) {
		if (response.status === 400 || response.status === 404 || response.status === 410) return null;
		throw new Error('Could not load the mini-app.');
	}
	const text = await response.text();
	if (text.length > MAX_BYTES) return null;
	const value = JSON.parse(text) as unknown;
	return value && typeof value === 'object' && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: null;
}

function didDocumentUrl(did: string): string | undefined {
	if (did.startsWith('did:plc:')) return `https://plc.directory/${did}`;
	const host = did.startsWith('did:web:') ? did.slice(8) : '';
	const origin = publicOrigin(`https://${host}`);
	return origin && `${origin}/.well-known/did.json`;
}

/** The PDS a DID document names, when it is a public HTTPS origin. */
function pdsOf(document: Record<string, unknown> | null, did: string): string | undefined {
	if (document?.id !== did || !Array.isArray(document.service)) return undefined;
	for (const service of document.service as Record<string, unknown>[]) {
		if (
			service &&
			typeof service.id === 'string' &&
			(service.id === '#atproto_pds' || service.id === `${did}#atproto_pds`) &&
			service.type === 'AtprotoPersonalDataServer'
		)
			return publicOrigin(service.serviceEndpoint);
	}
}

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
