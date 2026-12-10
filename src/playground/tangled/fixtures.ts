// Responses from Tangled's API, knots, PDSes, plc.directory and the Bluesky AppView, recorded
// on 2026-12-10 and shortened. Tests and examples read them through `recordedFetch`: they make
// no network requests.
import recorded from './recorded.json';

type Recorded = {
	name: string;
	method: string;
	url: string;
	status: number;
	post?: unknown;
	body?: unknown;
	text?: string;
};

type Profile = { did: string; handle: string; displayName?: string; labels: unknown[] };

const sorted = (value: unknown): unknown =>
	Array.isArray(value)
		? value.map(sorted)
		: value && typeof value === 'object'
			? Object.fromEntries(
					Object.entries(value)
						.filter(([, entry]) => entry !== undefined)
						.sort(([a], [b]) => a.localeCompare(b))
						.map(([key, entry]) => [key, sorted(entry)])
				)
			: value;

function keyOf(method: string, href: string, body?: unknown): string {
	const url = new URL(href);
	const params = [...url.searchParams].sort(([a], [b]) => a.localeCompare(b));
	return `${method} ${url.origin}${url.pathname}?${new URLSearchParams(params)} ${body === undefined ? '' : JSON.stringify(sorted(body))}`;
}

const responses = new Map(
	(recorded.responses as Recorded[]).map((entry) => [
		keyOf(entry.method, entry.url, entry.post),
		entry
	])
);
const profiles = new Map((recorded.profiles as Profile[]).map((profile) => [profile.did, profile]));

const PROFILES = 'https://public.api.bsky.app/xrpc/app.bsky.actor.getProfiles';

/** Requests made through `recordedFetch`, as `METHOD url`. */
export type RecordedFetch = typeof fetch & { calls: string[] };

export type RecordedFetchOptions = {
	/**
	 * Changes to the AppView's profiles, by DID: `null` leaves the account out, as the AppView
	 * does for a taken-down one; an object is merged in, e.g. `{ labels: [...] }`.
	 */
	profiles?: Record<string, Partial<Profile> | null>;
};

type Answer = { status: number; body?: unknown; text?: string };

/**
 * A `fetch` that answers from the recordings. An unrecorded request rejects, so a test that
 * needs one fails instead of reaching the network. `extra` answers more, by `METHOD url`; a URL
 * without a query answers every query. The AppView's `getProfiles` answers from the recorded
 * profiles, leaving out the accounts it has none for.
 */
export function recordedFetch(
	extra: Record<string, Answer> = {},
	options: RecordedFetchOptions = {}
): RecordedFetch {
	const calls: string[] = [];
	const more = new Map(
		Object.entries(extra).map(([request, entry]) => {
			const [method, url] = request.split(' ');
			return [url.includes('?') ? keyOf(method, url) : `${method} ${url}`, entry];
		})
	);
	const answer = async (input: RequestInfo | URL, init?: RequestInit) => {
		const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
		const method = init?.method ?? 'GET';
		calls.push(`${method} ${href}`);
		if (init?.signal?.aborted) throw init.signal.reason;
		const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
		const url = new URL(href);
		const found: Answer | undefined =
			more.get(keyOf(method, href)) ??
			more.get(`${method} ${url.origin}${url.pathname}`) ??
			responses.get(keyOf(method, href, body)) ??
			(method === 'GET' && `${url.origin}${url.pathname}` === PROFILES
				? profilesAnswer(url.searchParams.getAll('actors'), options)
				: undefined);
		if (!found) throw new TypeError(`No recorded response for ${method} ${href}`);
		return new Response(found.text ?? JSON.stringify(found.body), {
			status: found.status,
			headers: {
				'content-type': found.text === undefined ? 'application/json' : 'text/plain'
			}
		});
	};
	return Object.assign(answer, { calls }) as RecordedFetch;
}

function profilesAnswer(actors: string[], options: RecordedFetchOptions): Answer {
	const found = actors.flatMap((did) => {
		const change = options.profiles?.[did];
		const profile = profiles.get(did);
		if (change === null || (!profile && !change)) return [];
		return [{ did, handle: 'handle.invalid', labels: [], ...profile, ...change }];
	});
	return { status: 200, body: { profiles: found } };
}

/** The recorded body of a response, by its name in `recorded.json`. */
export function recordedBody(name: string): unknown {
	return (recorded.responses as Recorded[]).find((entry) => entry.name === name)?.body;
}
