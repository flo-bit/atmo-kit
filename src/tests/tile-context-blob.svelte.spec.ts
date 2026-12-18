import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { CODEC_RAW, createSync, toString } from '@atcute/cid';
import TilePlayer from '../lib/tiles/TilePlayer.svelte';
import type { TileAtproto } from '../lib/tiles/atproto.js';
import { parseTilePointer } from '../lib/tiles/pointer.js';
import { fakeHost } from './fake-tile-host.js';

const publisher = 'did:web:publisher.example';
const host = 'did:web:host.example';
const viewer = 'did:web:viewer.example';
const collection = 'community.lexicon.calendar.event';
const scope = `repo:${collection}?action=read`;
const space = `at:space/${host}/community.lexicon.calendar.collection/party`;
const recordCid = 'bafyrei' + 'a'.repeat(52);
const uri = `${space}/${host}/${collection}/party`;
const writeScope =
	'space:community.lexicon.calendar.collection?authority=*&collection=community.lexicon.calendar.rsvp&action=create&action=update&action=delete';
const pointer = parseTilePointer({ uri: `at://${publisher}/ing.dasl.masl/demo`, cid: recordCid })!;
const bytes = Uint8Array.from(
	atob(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
	),
	(c) => c.charCodeAt(0)
);
const cid = toString(createSync(CODEC_RAW, bytes));
const mimeType = 'image/png';
const file = new File([bytes], 'private.png', { type: mimeType });
const args = { uri, cid };

function policy(): TileAtproto {
	const content = { $type: 'blob', ref: { $link: cid }, mimeType, size: file.size };
	return {
		network: 'standard',
		access: 'context',
		trustedEventAuthor: host,
		trustedTilePublisher: publisher,
		params: {
			space,
			record: uri,
			cid: recordCid,
			value: { $type: collection, media: [{ content }] }
		},
		blob: { uri, recordCid, cid, mimeType, size: file.size, get: vi.fn(async () => file) }
	};
}

async function play(atproto = policy(), scopes = [scope]) {
	const frame = document.createElement('iframe');
	const sendProtocol = vi.fn();
	const tile = Object.assign(new EventTarget(), {
		manifest: { protocols: { atproto: { scopes } } },
		cid: pointer.cid,
		url: pointer.uri,
		renderContent: () => frame,
		sendProtocol,
		close: async () => frame.remove()
	});
	const kit = { refusable: [], guardFocus: () => ({ stop: vi.fn() }) };
	const props = {
		pointer,
		atproto,
		viewport: true,
		support: { supported: true, contained: true },
		host: {
			...fakeHost().host,
			network: 'standard' as const,
			scrollGuard: false as const,
			load: vi.fn().mockResolvedValue({ tile, kit })
		}
	};
	const { rerender, unmount } = await render(TilePlayer, props);
	await expect.poll(() => frame.isConnected).toBe(true);
	tile.dispatchEvent(new Event('load'));
	function send(kind: string, payload?: unknown) {
		tile.dispatchEvent(
			Object.assign(new Event('protocol'), { kind, protocol: 'atproto', payload })
		);
	}
	send('ready');
	const context = sendProtocol.mock.calls[0][2];
	let n = 0;
	async function request(input: unknown = args, op = 'getBlob') {
		const id = `a${++n}`;
		send('request', { op, id, args: input });
		const result = () =>
			sendProtocol.mock.calls.find(
				([, kind, payload]) => kind === 'result' && payload.id === id
			)?.[2];
		if (!result()) await expect.poll(result).toBeDefined();
		return result();
	}
	return {
		context,
		request,
		send,
		sendProtocol,
		update: (atproto: TileAtproto) => rerender({ ...props, atproto }),
		unmount
	};
}

it('serves a signed-out trusted preset one private image without granting Space or record access', async () => {
	const p = policy();
	const prompt = vi.fn(async () => 'declined' as const);
	p.signIn = { scope: writeScope, prompt };
	const self = 'space:community.lexicon.calendar.collection?authority=*&action=read_self';
	const t = await play(p, [scope, self, writeScope]);
	expect(t.context).toMatchObject({
		author: { did: publisher },
		scopes: [],
		spaces: {},
		describe: { scopes: { [self]: 'not-offered', [scope]: 'ready', [writeScope]: 'not-signed-in' } }
	});
	expect(t.context.visitor).toBeUndefined();
	expect((await t.request({ uri }, 'getRecord')).result).toBe('not-offered');
	for (const input of [
		{ ...args, repo: host },
		{ ...args, space },
		{ ...args, uri: uri + 'x' },
		{ uri, cid: recordCid },
		{ uri, cid: cid.slice(0, -1) + 'e' },
		null,
		[],
		{ uri }
	])
		expect((await t.request(input)).result).not.toBe('ready');
	expect(p.blob!.get).not.toHaveBeenCalled();
	const { result, value } = await t.request();
	expect(result).toBe('ready');
	expect(value).toBeInstanceOf(Blob);
	expect(value).not.toBeInstanceOf(File);
	expect(value.type).toBe(mimeType);
	expect(new Uint8Array(await value.arrayBuffer())).toEqual(bytes);
	expect(prompt).not.toHaveBeenCalled();
});

it.each([true, false])(
	'keeps independent exact public reads available (image declaration: %s)',
	async (declare) => {
		const p = policy();
		const record = `at://${host}/${collection}/party`;
		delete p.trustedEventAuthor;
		delete p.trustedTilePublisher;
		delete p.params.space;
		p.access = 'read';
		p.params.record = p.blob!.uri = record;
		const read = { repo: publisher, collection: 'app.example.note', rkey: 'self' };
		const note = `at://${publisher}/${read.collection}/self`;
		p.read = {
			...read,
			get: async () => ({ uri: note, cid: recordCid, value: { $type: read.collection } })
		};
		const t = await play(p, [
			`repo:${read.collection}?action=read&repos=author&rkey=self`,
			...(declare ? [scope] : [])
		]);
		expect((await t.request({ uri: record, cid })).result).toBe(declare ? 'ready' : 'not-offered');
		expect((await t.request({ uri: record }, 'getRecord')).result).toBe('not-declared');
		expect((await t.request({ uri: note }, 'getRecord')).result).toBe('ready');
	}
);

it('does not use a Space read or upload declaration for a presentation image', async () => {
	const p = policy();
	p.signIn = { scope: writeScope, prompt: vi.fn(async () => 'declined' as const) };
	const t = await play(p, [
		writeScope,
		'space:community.lexicon.calendar.collection?authority=*&action=read_self',
		'blob:image/png'
	]);
	expect(t.context.describe.scopes[writeScope]).toBe('not-signed-in');
	expect((await t.request()).result).toBe('not-offered');
	expect(p.blob!.get).not.toHaveBeenCalled();
});

it('refuses missing, confused, malformed and oversize grants before invoking host code', async () => {
	const p = policy();
	const t = await play(p);
	for (const change of [
		{ uri: uri + 'x' },
		{ recordCid: 'bafyrei' + 'b'.repeat(51) + 'a' },
		{ cid: recordCid },
		{ cid: 'bafkreiz' + 'a'.repeat(51) },
		{ cid: cid.slice(0, -1) + 'b' },
		{ mimeType: 'image/svg+xml' },
		{ size: 0 },
		{ size: 1.5 },
		{ size: 5 * 1024 * 1024 + 1 }
	]) {
		const blob = { ...p.blob!, ...change };
		const content = {
			$type: 'blob',
			ref: { $link: blob.cid },
			size: blob.size,
			mimeType: blob.mimeType
		};
		await t.update({ ...p, blob, params: { ...p.params, value: { $type: collection, content } } });
		expect((await t.request({ uri: blob.uri, cid: blob.cid })).result).toBe('not-offered');
	}
	for (const content of [
		undefined,
		{ $type: 'blob', ref: { $link: cid }, size: 1, mimeType },
		{ $type: 'blob', ref: { $link: cid, extra: 1 }, size: file.size, mimeType }
	]) {
		await t.update({ ...p, params: { ...p.params, value: { $type: collection, content } } });
		expect((await t.request()).result).toBe('not-offered');
	}
	expect(p.blob!.get).not.toHaveBeenCalled();
});

it('rejects bad bytes, wrong MIME, wrong length, undecodable data and excessive retries', async () => {
	const p = policy();
	const corrupted = bytes.slice();
	corrupted[10] ^= 1;
	const get = vi
		.fn(async () => file as Blob)
		.mockResolvedValueOnce(new Blob([corrupted], { type: mimeType }))
		.mockResolvedValueOnce(new Blob([bytes], { type: 'image/jpeg' }))
		.mockResolvedValueOnce(file.slice(0, 4, mimeType))
		.mockRejectedValueOnce(new Error('private details'));
	p.blob!.get = get;
	const t = await play(p);
	for (let i = 0; i < 4; i++)
		expect(await t.request()).toEqual({ id: `a${i + 1}`, result: 'failed', value: undefined });
	const invalid = bytes.slice(0, 10);
	const badCid = toString(createSync(CODEC_RAW, invalid));
	const badGet = vi.fn(async () => new Blob([invalid], { type: mimeType }));
	const content = { $type: 'blob', ref: { $link: badCid }, size: invalid.length, mimeType };
	await t.update({
		...p,
		blob: { ...p.blob!, get: badGet, cid: badCid, size: invalid.length },
		params: { ...p.params, value: { $type: collection, content } }
	});
	for (let i = 0; i < 6; i++) expect((await t.request({ uri, cid: badCid })).result).toBe('failed');
	expect(badGet).toHaveBeenCalledTimes(4);
});

it('cancels the old load on replacement and teardown, without blocking a member write', async () => {
	const p = policy();
	const wait = Promise.withResolvers<Blob>();
	const get = vi.fn<(signal: AbortSignal) => Promise<Blob>>(() => wait.promise);
	p.blob!.get = get;
	p.account = viewer;
	p.access = 'write';
	p.write = {
		space,
		collection: 'community.lexicon.calendar.rsvp',
		rkey: 'party',
		describe: vi.fn(() => null),
		commit: vi.fn()
	};
	const t = await play(p, [scope, writeScope]);
	const first = t.request();
	expect((await t.request()).result).toBe('failed');
	expect(get).toHaveBeenCalledOnce();
	expect(
		(await t.request({ space, collection: p.write.collection, rkey: 'party' }, 'deleteRecord'))
			.result
	).toBe('declined');
	await t.update({ ...p, blob: undefined });
	expect(get.mock.calls[0][0].aborted).toBe(true);
	expect((await first).result).toBe('failed');
	expect((await t.request()).result).toBe('not-offered');
	await t.update(p);
	t.send('request', { id: 'last', op: 'getBlob', args });
	await t.unmount();
	expect(get.mock.calls[1][0].aborted).toBe(true);
	wait.resolve(file);
	await new Promise((resolve) => setTimeout(resolve, 10));
	expect(
		t.sendProtocol.mock.calls.some(
			([, kind, result]) => kind === 'result' && (result.id === 'last' || result.value)
		)
	).toBe(false);
});
