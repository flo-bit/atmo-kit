/**
 * Pure helpers for a host's endpoints (spec §2.2): the URL check every `fetchExternal` and link
 * preview endpoint runs first, and a body read with a size cap and a deadline. Moved from Blento's
 * `helpers/ssrf.ts` and `atproto/did-documents.ts`.
 */

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function isPrivateIpv4(host: string): boolean {
	const m = host.match(IPV4);
	if (!m) return false;
	const [a, b] = m.slice(1).map(Number);
	if (a === 10 || a === 127 || a === 0) return true;
	if (a === 169 && b === 254) return true;
	if (a === 172 && b >= 16 && b <= 31) return true;
	if (a === 192 && b === 168) return true;
	if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
	if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
	if (a >= 224) return true;
	return false;
}

function isBlockedHost(host: string): boolean {
	const h = host.toLowerCase();
	// A trailing dot names the same host but would slip past the suffix checks below.
	if (h.endsWith('.')) return true;
	if (h === 'localhost' || h.endsWith('.localhost')) return true;
	if (h.endsWith('.local') || h.endsWith('.internal')) return true;
	if (h.includes(':')) return true;
	if (isPrivateIpv4(h)) return true;
	return false;
}

/**
 * The URL, when it is `https:` or `http:`, has no credentials and does not name a private, local
 * or IPv6-literal host; else throws. This checks the name, not what DNS resolves it to: fetch
 * with `redirect: 'manual'` (a redirect is a failure) from a runtime that cannot reach private
 * networks (Workers), or filter egress.
 */
export function parseSafeUrl(raw: string): URL {
	let u: URL;
	try {
		u = new URL(raw);
	} catch {
		throw new Error('Invalid URL');
	}
	if (u.protocol !== 'https:' && u.protocol !== 'http:') {
		throw new Error('Only http(s) URLs are allowed');
	}
	if (u.username || u.password) {
		throw new Error('URLs with credentials are not allowed');
	}
	if (isBlockedHost(u.hostname)) {
		throw new Error('Host is not allowed');
	}
	return u;
}

async function readCapped(
	response: Response,
	limit: number,
	signal: AbortSignal | undefined
): Promise<Uint8Array> {
	const length = Number(response.headers.get('content-length'));
	if (length > limit) {
		await response.body?.cancel().catch(() => {});
		throw new Error(`larger than ${limit} bytes`);
	}
	if (!response.body) return new Uint8Array(0);
	const reader = response.body.getReader();
	const aborted = new Promise<never>((_, reject) => {
		const stop = () => reject(new Error('timed out'));
		if (signal?.aborted) stop();
		else signal?.addEventListener('abort', stop, { once: true });
	});
	aborted.catch(() => {});
	const chunks: Uint8Array[] = [];
	let size = 0;
	try {
		for (;;) {
			const { value, done } = await Promise.race([reader.read(), aborted]);
			if (done) break;
			size += value.byteLength;
			if (size > limit) throw new Error(`larger than ${limit} bytes`);
			chunks.push(value);
		}
	} catch (error) {
		await reader.cancel().catch(() => {});
		throw error;
	}
	const out = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) {
		out.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return out;
}

/**
 * The body as text, at most `limit` bytes, before `signal` aborts; anything larger, or slower, is
 * a failure (the read is cancelled, nothing more is downloaded). A `content-length` over the
 * limit fails before reading.
 */
export async function readLimited(
	response: Response,
	limit: number,
	signal?: AbortSignal
): Promise<string> {
	return new TextDecoder().decode(await readCapped(response, limit, signal));
}

/** As `readLimited`, for bytes (an image or video for upload: 10 MB and 40 MB). */
export function readLimitedBytes(
	response: Response,
	limit: number,
	signal?: AbortSignal
): Promise<Uint8Array> {
	return readCapped(response, limit, signal);
}
