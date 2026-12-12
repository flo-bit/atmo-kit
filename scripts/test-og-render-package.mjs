import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { ogSchema, renderOgCard, serveOgImage } from '@atmo-dev/kit/og-render';

const read = (specifier) =>
	new Uint8Array(readFileSync(new URL(import.meta.resolve(specifier)))).buffer;
const assets = {
	wasm: read('@takumi-rs/wasm/takumi_wasm_bg.wasm'),
	regular: read('@atmo-dev/kit/og-render/fonts/NotoSans-Regular.ttf'),
	bold: read('@atmo-dev/kit/og-render/fonts/NotoSans-Bold.ttf')
};
const card = {
	kind: 'profile',
	brand: 'example.com',
	displayName: 'Ada <img src="https://example.com"> & Co',
	bio: 'A short bio',
	handle: 'ada.example.com'
};
const request = (headers = {}, method = 'GET') =>
	new Request('https://example.com/og.jpg', { headers, method });

function fixture(t) {
	const sql = new DatabaseSync(':memory:');
	t.after(() => sql.close());
	for (const statement of ogSchema) sql.exec(statement);
	const db = {
		prepare(query) {
			return {
				bind:
					(...args) =>
					() => ({ meta: sql.prepare(query).run(...args) })
			};
		},
		async batch(statements) {
			sql.exec('BEGIN');
			try {
				const result = statements.map((run) => run());
				sql.exec('COMMIT');
				return result;
			} catch (error) {
				sql.exec('ROLLBACK');
				throw error;
			}
		}
	};
	const store = new Map();
	const bucket = {
		async get(key) {
			const bytes = store.get(key);
			return bytes ? { size: bytes.byteLength, arrayBuffer: async () => bytes } : null;
		},
		async put(key, bytes) {
			store.set(key, bytes);
		}
	};
	const opts = {
		app: 'demo',
		request: request(),
		card,
		assets,
		budget: { db, daily: 3, cycle: 4, socialReserve: 1 },
		bucket,
		fallback: async () =>
			new Response('static', {
				headers: { 'Content-Type': 'image/png', ETag: 'stale', 'Set-Cookie': 'bad' }
			})
	};
	return {
		sql,
		store,
		opts,
		serve: (overrides = {}) => serveOgImage({ ...opts, ...overrides }),
		attempts: () => sql.prepare('SELECT sum(cycle_attempts) AS n FROM kit_og_budget').get().n ?? 0
	};
}
function isFallback(response) {
	assert.equal(response.headers.get('x-og-fallback'), '1');
	assert.equal(response.headers.get('cache-control'), 'public, max-age=60');
	assert.equal(response.headers.get('etag'), null);
	assert.equal(response.headers.get('set-cookie'), null);
}

test('the renderer stays out of the root entry', () => {
	const root = readFileSync(new URL(import.meta.resolve('@atmo-dev/kit')), 'utf8');
	assert.doesNotMatch(root, /og-render|@takumi-rs|NotoSans/);
});

test('storage errors and a missing schema fail closed, even on a cold start', async (t) => {
	const { serve, sql, attempts } = fixture(t);
	const bucket = {
		async get() {
			throw new Error('offline');
		}
	};
	isFallback(await serve({ bucket }));
	assert.equal(attempts(), 0);
	sql.exec('DROP TABLE kit_og_leases');
	isFallback(await serve());
	assert.equal(attempts(), 0);
	const unavailable = await serve({ fallback: async () => new Response('SPA') });
	assert.equal(unavailable.status, 503);
	assert.equal(unavailable.headers.get('cache-control'), 'no-store');
});

test('real WASM, packaged fonts, safe text, missing assets and binary artwork', async () => {
	const bytes = await renderOgCard(card, assets);
	assert.ok(bytes.length > 10000 && bytes.length < 1024 * 1024);
	assert.deepEqual([...bytes.slice(0, 2)], [255, 216]);
	assert.deepEqual([...bytes.slice(-2)], [255, 217]);
	const frame = Buffer.from(bytes).indexOf(Buffer.from([255, 192]));
	assert.ok(frame > 0);
	assert.deepEqual([...bytes.slice(frame + 5, frame + 9)], [2, 118, 4, 176]);
	const without = await renderOgCard({ ...card, handle: undefined }, assets);
	assert.deepEqual(without, await renderOgCard({ ...card, handle: 'handle.invalid' }, assets));
	assert.deepEqual(without, await renderOgCard({ ...card, handle: 'bad handle' }, assets));
	assert.notDeepEqual(bytes, without);
	const story = {
		kind: 'article',
		title: 'A title',
		byline: 'A writer',
		description: 'test '.repeat(400),
		brand: 'demo',
		artwork: 'cover'
	};
	const article = await renderOgCard(story, { ...assets, loadImage: async () => bytes });
	assert.notDeepEqual(article, await renderOgCard({ ...story, artwork: undefined }, assets));
	for (const invalid of [new Uint8Array(2 ** 21 + 1), new TextEncoder().encode('<svg/>')])
		await assert.rejects(renderOgCard(story, { ...assets, loadImage: async () => invalid }));
});

test('private edge, R2, HEAD, conditional hits and visibility before any lookup', async (t) => {
	const { serve, attempts, store } = fixture(t);
	const entries = new Map();
	let reads = 0;
	const edge = {
		origin: 'https://example.com',
		cache: {
			async match(key) {
				reads++;
				return entries.get(key)?.clone();
			},
			async put(key, response) {
				entries.set(key, response);
			}
		}
	};
	const first = await serve({ edge });
	assert.equal(first.headers.get('cache-control'), 'no-store');
	const etag = first.headers.get('etag');
	assert.ok(etag);
	assert.equal([...entries.values()][0].headers.get('cache-control'), 'public, max-age=86400');
	const conditional = request({ 'If-None-Match': `"other", ${etag.slice(2)}` });
	assert.equal((await serve({ request: conditional, edge, card: null })).status, 404);
	assert.equal((await serve({ request: conditional, edge })).status, 304);
	assert.equal(reads, 1);
	const head = await serve({ request: request({}, 'HEAD'), budget: undefined });
	assert.equal(head.body, null);
	assert.equal(head.headers.get('etag'), etag);
	store.clear();
	const hit = await serve({
		request: request({ 'User-Agent': 'Googlebot' }),
		edge,
		budget: undefined
	});
	assert.deepEqual(await hit.arrayBuffer(), await first.arrayBuffer());
	assert.equal(attempts(), 1);
});

test('every displayed input, app and revision invalidate the internal key', async (t) => {
	const { serve } = fixture(t);
	const keys = new Set();
	const bucket = {
		async get(key) {
			keys.add(key);
			return null;
		}
	};
	const story = {
		kind: 'event',
		title: 'A title',
		brand: 'demo',
		byline: 'today',
		description: 'details',
		artwork: 'art'
	};
	for (const input of [{ ...card, avatar: 'a', banner: 'b' }, story]) {
		for (const prop of Object.keys(input)) {
			const value = prop === 'kind' ? 'collection' : 'other';
			await serve({ card: { ...input, [prop]: value }, bucket, budget: undefined });
		}
		await serve({ card: input, bucket, budget: undefined });
	}
	await serve({ card: story, bucket, budget: undefined, app: 'another' });
	await serve({ card: story, bucket, budget: undefined, revision: '2' });
	assert.equal(keys.size, 17);
});

test('HEAD, bulk, missing infrastructure and invalid limits never spend', async (t) => {
	const { opts, serve, attempts } = fixture(t);
	const head = await serve({ request: request({}, 'HEAD') });
	isFallback(head);
	assert.equal(head.body, null);
	const verified = request({ 'user-agent': 'Discordbot' });
	verified.cf = { verifiedBotCategory: 'AI Crawler' };
	for (const overrides of [
		{ request: verified },
		{ request: request({ 'user-agent': 'Googlebot' }) },
		{ budget: undefined },
		{ bucket: undefined },
		...[0, NaN, 1.5, Infinity].map((daily) => ({ budget: { ...opts.budget, daily } }))
	])
		isFallback(await serve(overrides));
	assert.equal(attempts(), 0);
});

test('coalesces locally, denies simultaneous lease in another isolate and awaits persistence', async (t) => {
	const { opts, serve, attempts } = fixture(t);
	const { promise, resolve } = Promise.withResolvers();
	const { promise: put, resolve: started } = Promise.withResolvers();
	const bucket = {
		...opts.bucket,
		async put(...args) {
			started();
			await promise;
			return opts.bucket.put(...args);
		}
	};
	const first = serve({ bucket });
	await put;
	const second = serve({ bucket });
	isFallback(await serve());
	resolve();
	assert.deepEqual(await (await first).arrayBuffer(), await (await second).arrayBuffer());
	assert.equal(attempts(), 1);
});

test('failed renders and PUTs count, cool down, reserve social slots and enforce the cycle cap', async (t) => {
	const { opts, serve, attempts, sql } = fixture(t);
	const fail = { ...card, avatar: 'unavailable' };
	for (let i = 0; i < 2; i++) isFallback(await serve({ card: fail }));
	assert.equal(attempts(), 1);
	isFallback(
		await serve({
			bucket: {
				...opts.bucket,
				async put() {
					throw new Error('offline');
				}
			}
		})
	);
	assert.equal(attempts(), 2);
	const social = request({ 'User-Agent': 'Discordbot/2' });
	isFallback(await serve({ revision: 'new' }));
	assert.equal(attempts(), 2);
	assert.ok((await serve({ revision: 'new', request: social })).headers.has('etag'));
	isFallback(await serve({ revision: 'more', request: social }));
	assert.equal(attempts(), 3);
	sql.exec("UPDATE kit_og_budget SET day='2000-01-01'");
	isFallback(await serve({ card: fail, revision: '4' }));
	isFallback(await serve({ card: fail, revision: '5' }));
	assert.equal(attempts(), 4);
	sql.exec("UPDATE kit_og_budget SET day='2000-01-01', cycle='2000-01-01'");
	isFallback(await serve({ card: fail, revision: '6' }));
	assert.equal(attempts(), 1);
});
