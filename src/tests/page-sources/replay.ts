/** A `fetch` that answers from recorded responses and counts what was asked. */
export interface Recorded {
	url: string;
	status: number;
	body: unknown;
}

export interface Replay {
	fetch: typeof fetch;
	/** Every URL asked, in order. */
	calls: string[];
}

export function replay(recorded: Recorded[], extra: Record<string, () => Response> = {}): Replay {
	const calls: string[] = [];
	const impl = async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = String(input);
		calls.push(url);
		init?.signal?.throwIfAborted();
		if (extra[url]) return extra[url]();
		const hit = recorded.find((entry) => entry.url === url);
		if (!hit) throw new TypeError(`not recorded: ${url}`);
		return json(hit.body, hit.status);
	};
	return { fetch: impl as typeof fetch, calls };
}

export const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json' }
	});

/**
 * Origins the tests allow. Sources fail closed (no `allowedOrigins`: no `#endpoint` queries), so
 * the scenarios name what Blento's tests reached as "any public origin".
 */
export const TEST_ORIGINS: readonly string[] = [
	'https://public.api.bsky.app',
	'https://api.atmo.tools',
	'https://atmo.rsvp',
	'https://stream.place',
	'https://api.bsky.app',
	'https://appview.example.com',
	'https://a.example.com',
	'https://b.example.com'
];
