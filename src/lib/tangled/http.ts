import { isDid, isHandle } from '@atcute/lexicons/syntax';
import { appviewUrl } from '../events/atproto-helpers.js';
import type { TangledReadOptions } from './types.js';

/** Tangled's API (the `#tangled_pocket` service of `did:web:tangled.org`). */
export const TANGLED_API = 'https://api.tangled.org';

/** A request Tangled, a knot or a PDS answered with an error that may pass. */
export class TangledError extends Error {
	constructor(
		public status: number,
		message: string
	) {
		super(message);
	}
}

export type Params = Record<string, string | number | undefined>;

export function withParams(base: string, params: Params): string {
	const url = new URL(base);
	for (const [key, value] of Object.entries(params))
		if (value !== undefined) url.searchParams.set(key, String(value));
	return url.href;
}

/** 400 and 404 name nothing that exists, so there is nothing to show; anything else may pass. */
async function failed(response: Response): Promise<null> {
	const body = (await response.json().catch(() => null)) as {
		message?: unknown;
		error?: unknown;
	} | null;
	if (response.status === 400 || response.status === 404) return null;
	const message = body?.message ?? body?.error;
	throw new TangledError(
		response.status,
		typeof message === 'string' ? message : response.statusText || 'Not available'
	);
}

const MAX_BYTES = 1_000_000;

/** The body, or null when it is longer than `limit` bytes. */
async function readCapped(response: Response, limit = MAX_BYTES): Promise<Uint8Array | null> {
	if (!response.body) {
		const bytes = new Uint8Array(await response.arrayBuffer());
		return bytes.byteLength > limit ? null : bytes;
	}
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { value, done } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > limit) {
			await reader.cancel().catch(() => {});
			return null;
		}
		chunks.push(value);
	}
	const bytes = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return bytes;
}

type Init = { method?: string; body?: string; contentType?: string; external?: boolean };

async function request(url: string, options: TangledReadOptions, init: Init): Promise<Response> {
	return (options.fetch ?? fetch)(url, {
		method: init.method ?? 'GET',
		body: init.body,
		signal: options.signal,
		// Knots, PDSes and did:web hosts are named by records: no following them elsewhere.
		...(init.external ? { redirect: 'error' as const } : {}),
		headers: {
			accept: 'application/json',
			...(init.contentType ? { 'content-type': init.contentType } : {})
		}
	});
}

/** JSON, or null when the server says there is no such thing. */
export async function getJson<T>(
	url: string,
	options: TangledReadOptions,
	init: Init = {}
): Promise<T | null> {
	const response = await request(url, options, init);
	if (!response.ok) return failed(response);
	if (!init.external) return (await response.json()) as T;
	const bytes = await readCapped(response);
	return bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as T) : null;
}

/** Text of at most 1 MB from a knot or PDS, or null when it is missing, larger or binary. */
export async function getText(url: string, options: TangledReadOptions): Promise<string | null> {
	const response = await request(url, options, { external: true });
	if (!response.ok) return failed(response);
	const bytes = await readCapped(response);
	if (!bytes || bytes.subarray(0, 8000).includes(0)) return null;
	return new TextDecoder().decode(bytes);
}

export const api = <T>(method: string, params: Params, options: TangledReadOptions) =>
	getJson<T>(withParams(`${TANGLED_API}/xrpc/${method}`, params), options);

export const apiPost = <T>(method: string, body: unknown, options: TangledReadOptions) =>
	getJson<T>(`${TANGLED_API}/xrpc/${method}`, options, {
		method: 'POST',
		body: JSON.stringify(body),
		contentType: 'application/json'
	});

// In the browser, lookups that many embeds on a page repeat (a handle, a repository) are
// shared for five minutes. On the server every call fetches, so requests never share I/O.
const KEEP = 5 * 60_000;
const caches = new WeakMap<object, Map<string, { at: number; value: Promise<unknown> }>>();

export function remember<T>(
	options: TangledReadOptions,
	key: string,
	load: (options: TangledReadOptions) => Promise<T>
): Promise<T> {
	if (typeof window === 'undefined') return load(options);
	const owner = options.fetch ?? globalThis.fetch;
	let cache = caches.get(owner);
	if (!cache) caches.set(owner, (cache = new Map()));
	const hit = cache.get(key);
	let value = hit && Date.now() - hit.at < KEEP ? (hit.value as Promise<T>) : undefined;
	if (!value) {
		// Shared, so one caller's signal does not cancel it for the others.
		const loading = load({ fetch: options.fetch });
		const entries = cache;
		entries.set(key, { at: Date.now(), value: loading });
		loading.catch(() => {
			if (entries.get(key)?.value === loading) entries.delete(key);
		});
		if (entries.size > 200) entries.delete(entries.keys().next().value!);
		value = loading;
	}
	return untilAborted(value, options.signal);
}

function untilAborted<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
	if (!signal) return promise;
	if (signal.aborted) return Promise.reject(signal.reason);
	return new Promise((resolve, reject) => {
		const abort = () => reject(signal.reason);
		signal.addEventListener('abort', abort, { once: true });
		promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
	});
}

/** The DID of an account named by handle or DID, or null when the handle names nobody. */
export async function resolveDid(
	actor: string,
	options: TangledReadOptions = {}
): Promise<string | null> {
	if (isDid(actor)) return actor;
	if (!isHandle(actor)) return null;
	const handle = actor.toLowerCase();
	return remember(options, `handle:${handle}`, async (current) => {
		const body = await getJson<{ did?: unknown }>(
			withParams(`${appviewUrl()}/xrpc/com.atproto.identity.resolveHandle`, { handle }),
			current
		);
		return typeof body?.did === 'string' && isDid(body.did) ? body.did : null;
	});
}

// Names that never lead to a public server.
const LOCAL =
	/(?:^|\.)(?:localhost|local|internal|localdomain|home\.arpa|arpa|test|invalid|example|onion|lan|intranet|corp|private)$/;

/**
 * The origin of a public HTTPS host by name: no IP addresses, ports or local names. Not a full
 * guard: a public name can still lead to a private address.
 */
export function publicOrigin(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		return null;
	}
	const host = url.hostname.toLowerCase();
	return url.protocol === 'https:' &&
		!url.port &&
		!url.username &&
		!url.password &&
		host.includes('.') &&
		!host.endsWith('.') &&
		!host.startsWith('[') &&
		!/^[\d.]+$/.test(host) &&
		!/^0x/i.test(host) &&
		!LOCAL.test(host)
		? url.origin
		: null;
}

/** The knot a repository names, as an origin. */
export function knotOrigin(host: unknown): string | null {
	return typeof host === 'string' && /^[a-z0-9.-]+$/i.test(host)
		? publicOrigin(`https://${host}`)
		: null;
}

/** The PDS of an account, from its DID document; null when there is none. */
export async function pdsOf(did: string, options: TangledReadOptions): Promise<string | null> {
	return remember(options, `pds:${did}`, async (current) => {
		let url: string | null = null;
		if (/^did:plc:[a-z2-7]{24}$/.test(did)) url = `https://plc.directory/${did}`;
		else if (/^did:web:[a-z0-9.-]+$/i.test(did)) {
			const origin = publicOrigin(`https://${did.slice(8)}`);
			url = origin && `${origin}/.well-known/did.json`;
		}
		if (!url) return null;
		const document = await getJson<{ id?: unknown; service?: unknown }>(url, current, {
			external: did.startsWith('did:web:')
		});
		if (document?.id !== did || !Array.isArray(document.service)) return null;
		for (const service of document.service as Record<string, unknown>[]) {
			if (
				(service?.id === '#atproto_pds' || service?.id === `${did}#atproto_pds`) &&
				service.type === 'AtprotoPersonalDataServer'
			)
				return publicOrigin(service.serviceEndpoint);
		}
		return null;
	});
}
