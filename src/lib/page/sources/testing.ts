/**
 * Test helpers for card types (spec §3.2): replay recorded answers through `ctx.fetch`, and make
 * the global `fetch` throw while a card's `load` runs, so a read that bypasses sources fails.
 */

/** One recorded answer: `pnpm record` in the kit stores these per scenario. */
export interface Recorded {
	url: string;
	status: number;
	body: unknown;
}

export const jsonResponse = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json' }
	});

/**
 * A `fetch` (for `ResolveContext.fetch`) that answers from recorded responses and lists every URL
 * it was asked. An unrecorded URL rejects.
 */
export function replayFetch(
	recorded: readonly Recorded[],
	extra: Record<string, () => Response> = {}
): { fetch: typeof fetch; calls: string[] } {
	const calls: string[] = [];
	const impl = async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = String(input);
		calls.push(url);
		init?.signal?.throwIfAborted();
		if (extra[url]) return extra[url]();
		const hit = recorded.find((entry) => entry.url === url);
		if (!hit) throw new TypeError(`not recorded: ${url}`);
		return jsonResponse(hit.body, hit.status);
	};
	return { fetch: impl as typeof fetch, calls };
}

/** What `withoutGlobalFetch` throws, and lists in `attempts`. */
export class GlobalFetchError extends Error {
	constructor(public url: string) {
		super(`A read bypassed sources: fetch(${url})`);
		this.name = 'GlobalFetchError';
	}
}

/**
 * Runs `run` with `globalThis.fetch` replaced by one that throws, then restores it. Give the
 * sources context its own `fetch` (`replayFetch`); any other network read fails, and is listed
 * in `attempts` even when the code under test swallowed the error.
 *
 * ```ts
 * const { fetch } = replayFetch(recorded);
 * const sources = sourceReader({ ownerDid, fetch, allowedOrigins: DEFAULT_ALLOWED_ORIGINS, deps });
 * const { result, attempts } = await withoutGlobalFetch(() => card.load(node, { sources, now, deps }));
 * expect(attempts).toEqual([]);
 * ```
 *
 * Not safe to run concurrently with other code that needs the global `fetch`.
 */
export async function withoutGlobalFetch<T>(
	run: () => Promise<T> | T
): Promise<{ result: T; attempts: string[] }> {
	const original = globalThis.fetch;
	const attempts: string[] = [];
	globalThis.fetch = (async (input: RequestInfo | URL) => {
		const url = input instanceof Request ? input.url : String(input);
		attempts.push(url);
		throw new GlobalFetchError(url);
	}) as typeof fetch;
	try {
		const result = await run();
		return { result, attempts };
	} finally {
		globalThis.fetch = original;
	}
}
