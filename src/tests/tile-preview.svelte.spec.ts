import { afterEach, expect, it, vi } from 'vitest';
import { Tile, REFUSABLE } from '@dasl/tile-loader';
import { mountTilePreview, type TilePreviewOptions } from '../lib/tiles/preview.js';

const host = 'did:web:host.example';
const event = 'community.lexicon.calendar.event';
const space = `at:space/${host}/community.lexicon.calendar.collection/party`;
const scope = 'repo:community.lexicon.calendar.rsvp?action=create&action=update&action=delete';
const container = document.createElement('div');
let owner: AbortController;
function options(privateEvent = false): TilePreviewOptions {
	owner = new AbortController();
	document.body.append(container);
	return {
		name: 'Preview',
		loadDomain: 'load.example.com',
		files: [{ url: '/', type: 'text/html', bytes: new TextEncoder().encode('<p>Preview</p>') }],
		scopes: [scope],
		signal: owner.signal,
		onerror: vi.fn(),
		atproto: {
			network: 'standard',
			access: 'context',
			...(privateEvent && { trustedEventAuthor: host }),
			params: {
				...(privateEvent && { space }),
				record: `${privateEvent ? space + '/' : 'at://'}${host}/${event}/party`,
				cid: 'bafyrei' + 'a'.repeat(52),
				value: { $type: event, name: 'Dinner' }
			}
		}
	};
}

afterEach(() => {
	owner.abort();
	container.remove();
	vi.restoreAllMocks();
});

// Real memory loader and channel, but do not load a remote dock.
function dock() {
	const frame = document.createElement('iframe');
	const render = vi.spyOn(Tile.prototype, 'renderContent').mockReturnValue(frame);
	const close = vi.spyOn(Tile.prototype, 'close').mockResolvedValue(true);
	const send = vi.spyOn(Tile.prototype, 'sendProtocol').mockImplementation(() => {});
	const tile = () => render.mock.contexts[0] as Tile;
	const protocol = (protocol: string, kind: string, payload?: unknown) =>
		tile().dispatchEvent(Object.assign(new Event('protocol'), { protocol, kind, payload }));
	return { frame, render, close, send, tile, protocol };
}

it('previews unsigned private context without granting identity, actions or data exchange', async () => {
	const o = options(true);
	const { frame, render, close, send, tile, protocol } = dock();
	const dispose = await mountTilePreview(container, o);
	expect(tile().url).toBe('memory://preview');
	expect(render).toHaveBeenCalledWith(300, {
		sandbox: 'allow-scripts allow-same-origin',
		credentialless: true,
		refuse: REFUSABLE
	});
	expect(frame.inert && frame.isConnected).toBe(true);
	expect(frame.referrerPolicy).toBe('no-referrer');
	protocol('atproto', 'ready');
	expect(send).toHaveBeenCalledWith('atproto', 'context', {
		params: o.atproto.params,
		scopes: [],
		spaces: {},
		rev: 1,
		describe: { scopes: { [scope]: 'not-offered' }, unauthenticated: 'not-offered' }
	});
	for (const op of ['getRecord', 'putRecord', 'deleteRecord', 'getBlob']) {
		protocol('atproto', 'request', { op, id: op, args: {} });
		expect(send).toHaveBeenLastCalledWith(
			'atproto',
			'result',
			expect.objectContaining({ result: 'not-offered' })
		);
	}
	protocol('data', 'ready');
	expect(send).toHaveBeenCalledTimes(5);
	owner.abort();
	dispose();
	expect(frame.isConnected).toBe(false);
	expect(close).toHaveBeenCalledTimes(1);
});

it('sends one public request and revokes callbacks on failure', async () => {
	const o = options();
	const { protocol, send, tile, close } = dock();
	const onPayload = vi.fn();
	await mountTilePreview(container, { ...o, dataRequest: { payload: 'image', onPayload } });
	protocol('data', 'payload', 'early');
	protocol('data', 'ready');
	protocol('data', 'ready');
	protocol('data', 'payload', 'first');
	protocol('data', 'payload', 'repeat');
	expect(send).toHaveBeenCalledExactlyOnceWith('data', 'payload', 'image');
	expect(onPayload).toHaveBeenCalledExactlyOnceWith('first');
	tile().dispatchEvent(new Event('stopped'));
	tile().dispatchEvent(new Event('error'));
	protocol('atproto', 'ready');
	expect(send).toHaveBeenCalledTimes(1);
	expect(close).toHaveBeenCalledTimes(1);
	expect(o.onerror).toHaveBeenCalledTimes(1);
});

it('rejects unsafe policies, private data requests, remote files and cancellation before render', async () => {
	const o = options(true);
	const { render } = dock();
	for (const patch of [
		{ access: 'write' as const },
		{ network: 'none' as const },
		{ account: host },
		{ trustedTilePublisher: host },
		{ trustedEventAuthor: 'did:web:other.example' },
		{ params: { ...o.atproto.params, rsvp: null } },
		{ signIn: { scope, prompt: vi.fn() } },
		{ read: {} },
		{ write: {} }
	]) {
		await expect(
			mountTilePreview(container, { ...o, atproto: Object.assign({}, o.atproto, patch) })
		).rejects.toThrow('Invalid preview policy');
	}
	await expect(
		mountTilePreview(container, { ...o, dataRequest: { payload: {}, onPayload: vi.fn() } })
	).rejects.toThrow('Invalid preview policy');
	await expect(
		mountTilePreview(container, {
			...o,
			files: [...o.files, { ...o.files[0], url: '//other.example/a' }]
		})
	).rejects.toThrow('Invalid preview resource');
	const pending = mountTilePreview(container, o);
	owner.abort();
	await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
	expect(render).not.toHaveBeenCalled();
});
