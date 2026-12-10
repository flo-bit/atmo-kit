import { isDid, isHandle } from '@atcute/lexicons/syntax';
import { appviewUrl } from '../events/atproto-helpers.js';
import { safeHttpUrl } from '../urls.js';
import type { TangledReadOptions } from './types.js';

// ---------------------------------------------------------------------------------------------
// Reading from servers named by records. Shaped like `social/repository.ts` (on the `watch`
// branch), which tiles share; once that is on `main`, these come from there.
// ---------------------------------------------------------------------------------------------

const MAX_BYTES = 1_000_000;

/** How long a read may take by default, in milliseconds. */
export const READ_TIMEOUT = 3000;

/**
 * Runs `read` with a signal that aborts when `options.signal` does, or after `timeout`
 * milliseconds (`READ_TIMEOUT` by default): a server that answers slowly, or trickles its
 * bytes, cannot hold the caller. Requests still open when `read` settles are aborted.
 */
export async function withTimeout<T>(
	options: { signal?: AbortSignal; timeout?: number },
	read: (signal: AbortSignal) => Promise<T>
): Promise<T> {
	const controller = new AbortController();
	const timer = setTimeout(
		() => controller.abort(new DOMException('Timed out', 'TimeoutError')),
		options.timeout ?? READ_TIMEOUT
	);
	const stop = () => controller.abort(options.signal?.reason);
	if (options.signal?.aborted) stop();
	options.signal?.addEventListener('abort', stop, { once: true });
	try {
		return await read(controller.signal);
	} finally {
		clearTimeout(timer);
		options.signal?.removeEventListener('abort', stop);
		controller.abort();
	}
}

// Names that never lead to a public server.
const LOCAL =
	/(?:^|\.)(?:localhost|local|internal|localdomain|home\.arpa|arpa|test|invalid|example|onion|lan|intranet|corp|private)$/;

/**
 * Only public HTTPS hosts by name: no IP literals, ports or local names. Not a full SSRF guard:
 * a public name can still resolve to a private address.
 */
export function publicOrigin(value: unknown): string | undefined {
	const href = safeHttpUrl(value);
	if (!href) return undefined;
	const url = new URL(href);
	// `localhost.` is `localhost`.
	const host = url.hostname.toLowerCase().replace(/\.$/, '');
	if (
		url.protocol !== 'https:' ||
		url.port ||
		!host.includes('.') ||
		host.endsWith('.') ||
		/^[\d.]+$/.test(host) ||
		/^0x/i.test(host) ||
		host.startsWith('[') ||
		LOCAL.test(host)
	)
		return undefined;
	return `https://${host}`;
}

/**
 * The body, or undefined when it is larger than `max` bytes; reads no further. Stops when
 * `signal` aborts, also with a `fetch` that does not tie the body to its signal.
 */
export async function cappedBytes(
	response: Response,
	max: number,
	signal?: AbortSignal
): Promise<Uint8Array | undefined> {
	const length = Number(response.headers.get('content-length'));
	if (length > max) {
		await response.body?.cancel().catch(() => {});
		return undefined;
	}
	if (!response.body) {
		const bytes = new Uint8Array(await response.arrayBuffer());
		return bytes.byteLength > max ? undefined : bytes;
	}
	const reader = response.body.getReader();
	const stop = () => void reader.cancel(signal?.reason).catch(() => {});
	if (signal?.aborted) stop();
	signal?.addEventListener('abort', stop, { once: true });
	const chunks: Uint8Array[] = [];
	let size = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			size += value.byteLength;
			if (size > max) {
				await reader.cancel().catch(() => {});
				return undefined;
			}
			chunks.push(value);
		}
	} finally {
		signal?.removeEventListener('abort', stop);
	}
	if (signal?.aborted) throw signal.reason;
	const bytes = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return bytes;
}

/** The body as text, or undefined when it is larger than `max` bytes; reads no further. */
export async function cappedText(
	response: Response,
	max: number,
	signal?: AbortSignal
): Promise<string | undefined> {
	const bytes = await cappedBytes(response, max, signal);
	return bytes && new TextDecoder().decode(bytes);
}

/** Where the DID document of a `did:plc` or a `did:web` on a public host is. */
export function didDocumentUrl(did: string): string | undefined {
	if (/^did:plc:[a-z2-7]{24}$/.test(did)) return `https://plc.directory/${did}`;
	const host = did.startsWith('did:web:') ? did.slice(8) : '';
	const origin = /^[a-z0-9.-]+$/i.test(host) ? publicOrigin(`https://${host}`) : undefined;
	return origin && `${origin}/.well-known/did.json`;
}

/** The PDS a DID document names, when it is a public HTTPS origin. */
export function pdsOf(document: Record<string, unknown> | null, did: string): string | undefined {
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

// ---------------------------------------------------------------------------------------------
// Tangled's own.
// ---------------------------------------------------------------------------------------------

/** Tangled's API (the `#tangled_pocket` service of `did:web:tangled.org`). */
export const TANGLED_API = 'https://api.tangled.org';

/** A server answered with an error that may pass, or not in time. */
export class TangledError extends Error {
	constructor(
		public status: number,
		message: string
	) {
		super(message);
		this.name = 'TangledError';
	}
}

/**
 * The read needs a server the `hosts` option leaves out: a knot, PDS or `did:web` host that
 * neither Tangled nor Bluesky runs. Read it again with that allowed, e.g. after a click.
 */
export class TangledHostError extends Error {
	constructor(public origin: string) {
		super(`Not contacted: ${origin}`);
		this.name = 'TangledHostError';
	}
}

/**
 * Whether Tangled or Bluesky runs the server at this origin: knots on `*.tangled.sh`, PDSes
 * on `*.host.bsky.network` and `tngl.sh`.
 */
export function isTangledHost(origin: string): boolean {
	let host: string;
	try {
		const url = new URL(origin);
		if (url.protocol !== 'https:' || url.port) return false;
		host = url.hostname.toLowerCase();
	} catch {
		return false;
	}
	return host.endsWith('.tangled.sh') || host === 'tngl.sh' || host.endsWith('.host.bsky.network');
}

/** The origin, when the read may contact it; throws `TangledHostError` when it may not. */
export function permit(origin: string, options: TangledReadOptions): string {
	const hosts = options.hosts ?? 'tangled';
	const allowed =
		hosts === 'any' || (hosts === 'tangled' ? isTangledHost(origin) : hosts(origin) === true);
	if (!allowed) throw new TangledHostError(origin);
	return origin;
}

/** The knot a repository names (a host name), as an origin. */
export function knotOrigin(host: unknown): string | undefined {
	return typeof host === 'string' && /^[a-z0-9.-]+$/i.test(host)
		? publicOrigin(`https://${host}`)
		: undefined;
}

export type Params = Record<string, string | number | readonly string[] | undefined>;

export function withParams(base: string, params: Params): string {
	const url = new URL(base);
	for (const [key, value] of Object.entries(params)) {
		if (value === undefined) continue;
		if (Array.isArray(value)) for (const item of value) url.searchParams.append(key, item);
		else url.searchParams.set(key, String(value));
	}
	return url.href;
}

type Init = {
	method?: string;
	body?: string;
	/** Tangled's API: its error messages are read. */
	api?: boolean;
	/** 400, 404 and 410 throw too, instead of meaning "nothing". */
	strict?: boolean;
};

/**
 * The body of a successful answer, capped at a megabyte (undefined when larger); null when the
 * server says there is no such thing (400, 404, 410). Redirects are not followed: `manual`, as
 * Workers refuse `error`. Other failures throw `TangledError`, without reading the body beyond
 * Tangled's own short error message.
 */
async function request(
	url: string,
	options: TangledReadOptions,
	init: Init = {}
): Promise<Uint8Array | undefined | null> {
	const response = await (options.fetch ?? fetch)(url, {
		method: init.method ?? 'GET',
		body: init.body,
		signal: options.signal,
		redirect: 'manual',
		headers: {
			accept: 'application/json, text/plain',
			...(init.body ? { 'content-type': 'application/json' } : {})
		}
	});
	if (
		!init.strict &&
		(response.status === 400 || response.status === 404 || response.status === 410)
	) {
		await response.body?.cancel().catch(() => {});
		return null;
	}
	if (response.type === 'opaqueredirect' || response.status < 200 || response.status > 299) {
		const message = init.api ? await errorMessage(response, options.signal) : undefined;
		if (!init.api) await response.body?.cancel().catch(() => {});
		throw new TangledError(response.status, message ?? (response.statusText || 'Not available'));
	}
	return cappedBytes(response, MAX_BYTES, options.signal);
}

/** Tangled's `{ error, message }`, from at most 4 KB of the body. */
async function errorMessage(response: Response, signal?: AbortSignal): Promise<string | undefined> {
	try {
		const text = await cappedText(response, 4096, signal);
		const body = text ? (JSON.parse(text) as { message?: unknown; error?: unknown }) : null;
		const message = body?.message ?? body?.error;
		return typeof message === 'string' ? message.slice(0, 200) : undefined;
	} catch {
		return undefined;
	}
}

async function json<T>(url: string, options: TangledReadOptions, init?: Init): Promise<T | null> {
	const bytes = await request(url, options, init);
	if (!bytes) return null;
	const value = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
	return value && typeof value === 'object' && !Array.isArray(value) ? (value as T) : null;
}

async function text(url: string, options: TangledReadOptions, init?: Init): Promise<string | null> {
	const bytes = await request(url, options, init);
	// Larger than a megabyte, or binary.
	if (!bytes || bytes.subarray(0, 8000).includes(0)) return null;
	return new TextDecoder().decode(bytes);
}

/** JSON from Tangled's API; null when it has no such thing. */
export const api = <T>(method: string, params: Params, options: TangledReadOptions) =>
	json<T>(withParams(`${TANGLED_API}/xrpc/${method}`, params), options, { api: true });

export const apiPost = <T>(method: string, body: unknown, options: TangledReadOptions) =>
	json<T>(`${TANGLED_API}/xrpc/${method}`, options, {
		method: 'POST',
		body: JSON.stringify(body),
		api: true
	});

/** Text from Tangled's API, e.g. a file; null when missing, binary or over a megabyte. */
export const apiText = (method: string, params: Params, options: TangledReadOptions) =>
	text(withParams(`${TANGLED_API}/xrpc/${method}`, params), options, { api: true });

/** JSON from the AppView set with `configureAtproto`. */
export const appview = <T>(
	method: string,
	params: Params,
	options: TangledReadOptions,
	init?: Pick<Init, 'strict'>
) => json<T>(withParams(`${appviewUrl()}/xrpc/${method}`, params), options, init);

/** JSON from a knot or PDS, which `options.hosts` must allow. */
export const hostJson = <T>(
	origin: string,
	path: string,
	params: Params,
	options: TangledReadOptions
) => json<T>(withParams(`${permit(origin, options)}${path}`, params), options);

/** Text from a knot or PDS, which `options.hosts` must allow; null when missing or binary. */
export const hostText = (
	origin: string,
	path: string,
	params: Params,
	options: TangledReadOptions
) => text(withParams(`${permit(origin, options)}${path}`, params), options);

// In the browser, lookups that many embeds on a page repeat (a handle, a repository) are
// shared for five minutes. On the server every call fetches, so requests never share I/O.
const KEEP = 5 * 60_000;
const caches = new WeakMap<object, Map<string, { at: number; value: Promise<unknown> }>>();

/**
 * A shared lookup. It has its own time limit (`options.timeout`), so one caller's signal does
 * not cancel it for the others and it never waits longer than a read may.
 */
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
		const loading = withTimeout({ timeout: options.timeout }, (signal) =>
			load({ fetch: options.fetch, timeout: options.timeout, signal })
		);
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
export async function didOf(actor: string, options: TangledReadOptions): Promise<string | null> {
	if (isDid(actor)) return actor;
	if (!isHandle(actor)) return null;
	const handle = actor.toLowerCase();
	return remember(options, `handle:${handle}`, async (current) => {
		const body = await appview<{ did?: unknown }>(
			'com.atproto.identity.resolveHandle',
			{ handle },
			current
		);
		return typeof body?.did === 'string' && isDid(body.did) ? body.did : null;
	});
}

/**
 * The PDS of an account, from its DID document; null when there is none. A `did:web` document
 * is on the account's own host, which `options.hosts` must allow, as must the PDS.
 */
export async function pdsOfDid(did: string, options: TangledReadOptions): Promise<string | null> {
	const url = didDocumentUrl(did);
	if (!url) return null;
	if (did.startsWith('did:web:')) permit(new URL(url).origin, options);
	const pds = await remember(options, `pds:${did}`, async (current) =>
		pdsOf(await json<Record<string, unknown>>(url, current), did)
	);
	return pds ? permit(pds, options) : null;
}
