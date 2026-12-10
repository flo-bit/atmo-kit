/**
 * Reading a record straight from its author's PDS: the DID document, the PDS it names, and
 * small JSON bodies. No Svelte; safe on the server.
 */
import { safeHttpUrl } from '../urls.js';

export type RepositoryReadOptions = { fetch?: typeof fetch; signal?: AbortSignal };

const MAX_BYTES = 1_000_000;

/** How long a loader that reads from other servers may take by default, in milliseconds. */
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

/** The body as text, or undefined when it is larger than `max` bytes; reads no further. */
export async function cappedText(response: Response, max: number): Promise<string | undefined> {
	const length = Number(response.headers.get('content-length'));
	if (length > max) {
		await response.body?.cancel().catch(() => {});
		return undefined;
	}
	if (!response.body) return response.text();
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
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
	const bytes = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return new TextDecoder().decode(bytes);
}

/**
 * A JSON object, without following redirects. `null` for 400, 404 and 410, and for a body over
 * a megabyte or that is not an object; throws `message` for any other failure.
 */
export async function readJson(
	url: string,
	options: RepositoryReadOptions,
	message: string
): Promise<Record<string, unknown> | null> {
	// Redirects are not followed: `manual`, as Workers refuse `error`. A redirect is a failure.
	const response = await (options.fetch ?? fetch)(url, {
		signal: options.signal,
		redirect: 'manual',
		headers: { accept: 'application/json' }
	});
	if (response.status === 400 || response.status === 404 || response.status === 410) {
		await response.body?.cancel().catch(() => {});
		return null;
	}
	if (response.type === 'opaqueredirect' || response.status < 200 || response.status > 299) {
		await response.body?.cancel().catch(() => {});
		throw new Error(message);
	}
	const text = await cappedText(response, MAX_BYTES);
	if (text === undefined) return null;
	const value = JSON.parse(text) as unknown;
	return value && typeof value === 'object' && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: null;
}

/** Where the DID document of a `did:plc` or a `did:web` on a public host is. */
export function didDocumentUrl(did: string): string | undefined {
	if (did.startsWith('did:plc:')) return `https://plc.directory/${did}`;
	const host = did.startsWith('did:web:') ? did.slice(8) : '';
	const origin = publicOrigin(`https://${host}`);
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
