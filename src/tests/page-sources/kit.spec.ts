/** What the kit adds to Blento's sources: fail-closed origins, `fetchJson`, `sourceReader`, test helpers. */
import { describe, expect, it } from 'vitest';
import {
	DEFAULT_ALLOWED_ORIGINS,
	depRecorder,
	fetchJson,
	GlobalFetchError,
	jsonResponse,
	memoryCache,
	replayFetch,
	resolveSource,
	sourceReader,
	withoutGlobalFetch,
	type ResolveContext
} from '../../lib/page/sources/index.js';

const OWNER = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const TOOLS = 'https://api.atmo.tools';
const BSKY = 'https://public.api.bsky.app';
const PDS = 'https://pds.example.com';

function server(handler: (url: URL) => Response = () => jsonResponse({ ok: true })) {
	const calls: string[] = [];
	const fetch = (async (input: RequestInfo | URL) => {
		calls.push(String(input));
		return handler(new URL(String(input)));
	}) as typeof globalThis.fetch;
	return { fetch, calls };
}

const endpointQuery = (uri: string) => ({
	$type: 'page.atmo.source#query',
	target: { $type: 'page.atmo.source#endpoint', uri },
	method: 'app.bsky.actor.getProfile',
	params: { actor: OWNER }
});

describe('fail closed', () => {
	it('DEFAULT_ALLOWED_ORIGINS is the AppView, api.atmo.tools, atmo.rsvp and stream.place', () => {
		expect(DEFAULT_ALLOWED_ORIGINS).toEqual([
			'https://public.api.bsky.app',
			'https://api.atmo.tools',
			'https://atmo.rsvp',
			'https://stream.place'
		]);
		expect(Object.isFrozen(DEFAULT_ALLOWED_ORIGINS)).toBe(true);
	});

	it('a context without allowedOrigins refuses #endpoint queries and asks nothing', async () => {
		const { fetch, calls } = server();
		const result = await resolveSource(endpointQuery(BSKY), { ownerDid: OWNER, fetch });
		expect(result).toMatchObject({ status: 'unavailable', diagnostics: [{ code: 'denied' }] });
		expect(calls).toEqual([]);
	});

	it("…including the host's own origin in a browser", async () => {
		const { fetch, calls } = server();
		const own = 'https://atmo.social';
		const result = await resolveSource(endpointQuery(own), { ownerDid: OWNER, fetch });
		expect(result.diagnostics[0].code).toBe('denied');
		expect(calls).toEqual([]);
	});

	it('a context without allowedOrigins refuses #didService targets', async () => {
		const { fetch, calls } = server(() =>
			jsonResponse({ id: OWNER, service: [{ id: '#svc', serviceEndpoint: TOOLS }] })
		);
		const source = {
			$type: 'page.atmo.source#query',
			target: { $type: 'page.atmo.source#didService', did: OWNER, id: '#svc' },
			method: 'x.y.z'
		};
		const result = await resolveSource(source, { ownerDid: OWNER, fetch });
		expect(result.diagnostics[0].code).toBe('denied');
		expect(calls).toEqual([`https://plc.directory/${OWNER}`]);
	});

	it('with DEFAULT_ALLOWED_ORIGINS the AppView is reached', async () => {
		const { fetch, calls } = server(() => jsonResponse({ did: OWNER, handle: 'a.example.com' }));
		const ctx = { ownerDid: OWNER, fetch, allowedOrigins: DEFAULT_ALLOWED_ORIGINS };
		expect((await resolveSource(endpointQuery(BSKY), ctx)).status).toBe('ok');
		expect(calls).toHaveLength(1);
	});

	it("PDS reads still go to the repository's public PDS without a list", async () => {
		const { fetch } = server((url) =>
			url.hostname === 'plc.directory'
				? jsonResponse({ id: OWNER, service: [{ id: '#atproto_pds', serviceEndpoint: PDS }] })
				: jsonResponse({ records: [] })
		);
		const records = { $type: 'page.atmo.source#repoRecords', collection: 'a.b.c' };
		expect(await resolveSource(records, { ownerDid: OWNER, fetch })).toMatchObject({
			status: 'ok',
			endpoint: PDS
		});
	});
});

describe('fetchJson', () => {
	const ctx = (extra: Partial<ResolveContext> = {}) => {
		const deps = depRecorder();
		const net = server(() => jsonResponse({ items: [1, 2] }));
		const context: ResolveContext = {
			ownerDid: OWNER,
			fetch: net.fetch,
			allowedOrigins: [TOOLS],
			deps,
			...extra
		};
		return { context, deps, calls: net.calls };
	};

	it('GETs <origin>/xrpc/<method> with sorted params, leaves out undefined, repeats arrays', async () => {
		const { context, calls } = ctx();
		const result = await fetchJson(context, TOOLS, 'tools.atmo.api.getThing', {
			z: 'last',
			a: 1,
			flag: true,
			gone: undefined,
			tags: ['x', 'y']
		});
		expect(result).toMatchObject({
			status: 'ok',
			data: { items: [1, 2] },
			type: 'tools.atmo.api.getThing',
			validated: false,
			endpoint: TOOLS
		});
		expect(calls).toEqual([
			`${TOOLS}/xrpc/tools.atmo.api.getThing?a=1&flag=true&tags=x&tags=y&z=last`
		]);
	});

	it('records external(origin, method)', async () => {
		const { context, deps } = ctx();
		await fetchJson(context, TOOLS, 'tools.atmo.api.getThing', { a: 1 });
		expect(deps.list()).toEqual([
			{ dep: { kind: 'external', origin: TOOLS, method: 'tools.atmo.api.getThing' }, status: 'ok' }
		]);
	});

	it('records a failure as unavailable', async () => {
		const deps = depRecorder();
		const { fetch } = server(() => jsonResponse({ error: 'Down' }, 503));
		const result = await fetchJson(
			{ ownerDid: OWNER, fetch, allowedOrigins: [TOOLS], deps },
			TOOLS,
			'tools.atmo.api.getThing'
		);
		expect(result.status).toBe('unavailable');
		expect(deps.list()[0].status).toBe('unavailable');
	});

	it('refuses an origin outside allowedOrigins, and every origin without a list', async () => {
		for (const extra of [{}, { allowedOrigins: undefined }]) {
			const { context, calls } = ctx(extra);
			const result = await fetchJson(context, 'https://evil.example.com', 'x.y.z');
			expect(result).toMatchObject({ status: 'unavailable', diagnostics: [{ code: 'denied' }] });
			const unlisted = await fetchJson({ ...context, allowedOrigins: undefined }, TOOLS, 'x.y.z');
			expect(unlisted.diagnostics[0].code).toBe('denied');
			expect(calls).toEqual([]);
		}
	});

	it('refuses a URL with a path, an invalid method or non-scalar params', async () => {
		const { context, calls } = ctx();
		expect((await fetchJson(context, `${TOOLS}/xrpc`, 'x.y.z')).diagnostics[0].code).toBe('denied');
		expect((await fetchJson(context, TOOLS, 'not a method')).diagnostics[0].code).toBe('invalid');
		const nested = { a: { b: 1 } } as never;
		expect((await fetchJson(context, TOOLS, 'x.y.z', nested)).diagnostics[0].code).toBe('invalid');
		expect(calls).toEqual([]);
	});

	it('is cached and shared like any query', async () => {
		const { context, calls } = ctx({ cache: memoryCache() });
		const [a, b] = await Promise.all([
			fetchJson(context, TOOLS, 'x.y.z', { q: 1 }),
			fetchJson(context, TOOLS, 'x.y.z', { q: 1 })
		]);
		const c = await fetchJson(context, TOOLS, 'x.y.z', { q: 1 });
		expect([a.status, b.status, c.status]).toEqual(['ok', 'ok', 'ok']);
		expect(calls).toHaveLength(1);
	});

	it('counts against the request budget', async () => {
		const { context, calls } = ctx({ budget: { maxRequests: 1 } });
		await fetchJson(context, TOOLS, 'x.y.z', { q: 1 });
		const second = await fetchJson(context, TOOLS, 'x.y.z', { q: 2 });
		expect(second.diagnostics[0].code).toBe('budgetExceeded');
		expect(calls).toHaveLength(1);
	});

	it('validates the answer of a known method', async () => {
		const { fetch } = server(() => jsonResponse({ not: 'a profile' }));
		const result = await fetchJson(
			{ ownerDid: OWNER, fetch, allowedOrigins: [BSKY] },
			BSKY,
			'app.bsky.actor.getProfile',
			{ actor: OWNER }
		);
		expect(result.diagnostics[0].code).toBe('invalidResponse');
	});
});

describe('sourceReader', () => {
	it('binds the context; a card sees only the owner and route params', async () => {
		const deps = depRecorder();
		const { fetch, calls } = server(() => jsonResponse({ ok: 1 }));
		const reader = sourceReader({
			ownerDid: OWNER,
			routeParams: { rkey: 'abc' },
			fetch,
			deps,
			allowedOrigins: [TOOLS]
		});
		expect(reader.context).toEqual({ ownerDid: OWNER, routeParams: { rkey: 'abc' } });
		expect(Object.isFrozen(reader)).toBe(true);
		expect(Object.isFrozen(reader.context)).toBe(true);
		expect('fetch' in reader.context).toBe(false);
		expect((await reader.fetchJson(TOOLS, 'x.y.z')).status).toBe('ok');
		expect((await reader.resolveSource({ $type: 'page.atmo.source#ownerDid' })).data).toBe(OWNER);
		const node = {
			id: 'n',
			inputs: [{ name: 'a', source: { ...endpointQuery(TOOLS), method: 'x.y.w' } }]
		};
		expect((await reader.resolveNode(node as never)).inputs.a.status).toBe('ok');
		expect(calls).toHaveLength(2);
		expect(deps.list().map(({ dep }) => dep.kind)).toEqual(['external', 'external']);
	});
});

describe('withoutGlobalFetch', () => {
	it('a read through sources with its own fetch passes', async () => {
		const { fetch } = replayFetch([
			{ url: `${TOOLS}/xrpc/x.y.z?q=1`, status: 200, body: { answer: 42 } }
		]);
		const reader = sourceReader({ ownerDid: OWNER, fetch, allowedOrigins: [TOOLS] });
		const { result, attempts } = await withoutGlobalFetch(() =>
			reader.fetchJson<{ answer: number }>(TOOLS, 'x.y.z', { q: 1 })
		);
		expect(result.data?.answer).toBe(42);
		expect(attempts).toEqual([]);
	});

	it('a read that bypasses sources throws, and is listed even when swallowed', async () => {
		const original = globalThis.fetch;
		const { attempts } = await withoutGlobalFetch(async () => {
			await expect(fetch('https://example.com/data.json')).rejects.toBeInstanceOf(GlobalFetchError);
			await fetch('https://example.com/other').catch(() => undefined);
		});
		expect(attempts).toEqual(['https://example.com/data.json', 'https://example.com/other']);
		expect(globalThis.fetch).toBe(original);
	});

	it('restores fetch when the run throws', async () => {
		const original = globalThis.fetch;
		await expect(
			withoutGlobalFetch(() => {
				throw new Error('boom');
			})
		).rejects.toThrow('boom');
		expect(globalThis.fetch).toBe(original);
	});

	it('replayFetch rejects what was not recorded', async () => {
		const { fetch, calls } = replayFetch([]);
		await expect(fetch('https://example.com/x')).rejects.toThrow('not recorded');
		expect(calls).toEqual(['https://example.com/x']);
	});
});
