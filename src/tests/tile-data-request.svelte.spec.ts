import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import TilePlayer, { type TilePlayerProps } from '../lib/tiles/TilePlayer.svelte';
import { parseTilePointer } from '../lib/tiles/pointer.js';
import { fakeHost } from './fake-tile-host.js';

const pointer = parseTilePointer({
	uri: 'at://did:plc:aaaaaaaaaaaaaaaaaaaaaaaa/ing.dasl.masl/demo',
	cid: 'b' + 'a'.repeat(58)
})!;

async function player(
	dataRequest?: TilePlayerProps['dataRequest'],
	theme: TilePlayerProps['theme'] = false
) {
	const frame = document.createElement('iframe');
	const tile = Object.assign(new EventTarget(), {
		manifest: { protocols: { atproto: {} } },
		cid: pointer.cid,
		url: pointer.uri,
		renderContent: () => frame,
		sendProtocol: vi.fn(),
		close: async () => frame.remove()
	});
	const kit = { refusable: [], guardFocus: () => ({ stop: vi.fn() }) };
	const props: TilePlayerProps = {
		pointer,
		host: {
			...fakeHost().host,
			network: 'standard',
			scrollGuard: false,
			load: vi.fn().mockResolvedValue({ tile, kit })
		},
		support: { supported: true, contained: true },
		viewport: true,
		atproto: { network: 'standard', access: 'context', params: {} },
		onerror: vi.fn(),
		theme,
		dataRequest
	};
	const result = await render(TilePlayer, props);
	await expect.poll(() => frame.isConnected).toBe(true);
	const emit = (kind: string, payload?: unknown, protocol = 'data') =>
		tile.dispatchEvent(Object.assign(new Event('protocol'), { protocol, kind, payload }));
	return { ...result, props, emit, frame, send: tile.sendProtocol };
}

it('sends one request alongside repeated themes and delivers only subsequent data payloads', async () => {
	const request = { payload: { id: 1 }, onPayload: vi.fn() };
	const { emit, send, props, rerender, unmount } = await player(request, { scheme: 'dark' });
	emit('payload', 'early');
	emit('ready', null, 'other');
	expect(send).not.toHaveBeenCalled();
	emit('ready');
	emit('ready');
	await rerender({ ...props, theme: { scheme: 'light' } });
	const theme = (scheme: string) => [
		'data',
		'payload',
		{ theme: expect.objectContaining({ scheme }) }
	];
	expect(send.mock.calls).toEqual([
		theme('dark'),
		['data', 'payload', request.payload],
		theme('dark'),
		theme('light')
	]);
	emit('payload', 'wrong', 'other');
	emit('unknown');
	emit('payload', null);
	const blob = new Blob(['ok']);
	emit('payload', blob);
	await unmount();
	emit('payload', 'late');
	expect(request.onPayload.mock.calls).toEqual([[null], [blob]]);
});

it('never opts in a running player or transfers replies to a replacement request', async () => {
	const next = { payload: 'second', onPayload: vi.fn() };
	for (const initial of [undefined, { payload: 'first', onPayload: vi.fn() }]) {
		const { emit, send, props, rerender, unmount } = await player(initial);
		emit('ready');
		await rerender({ ...props, dataRequest: next });
		emit('ready');
		emit('payload', 'late');
		expect(send).toHaveBeenCalledTimes(initial ? 1 : 0);
		if (initial) expect(initial.onPayload).not.toHaveBeenCalled();
		await unmount();
	}
	expect(next.onPayload).not.toHaveBeenCalled();
});

it('does not replay, accept replies or propagate a stale failure after viewport resume', async () => {
	const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
	try {
		let reject!: () => void;
		const onPayload = vi.fn(() => new Promise<void>((_, fail) => (reject = fail)));
		const { emit, frame, send, props } = await player({ payload: 'test', onPayload });
		emit('ready');
		emit('payload', 1);
		// With the atproto handshake still pending, hiding cancels this frame immediately.
		hidden.mockReturnValue(true);
		document.dispatchEvent(new Event('visibilitychange'));
		expect(frame.isConnected).toBe(false);
		hidden.mockReturnValue(false);
		document.dispatchEvent(new Event('visibilitychange'));
		await expect.poll(() => frame.isConnected).toBe(true);
		emit('ready');
		emit('payload', 2);
		reject();
		await Promise.resolve();
		expect(send).toHaveBeenCalledOnce();
		expect(onPayload).toHaveBeenCalledOnce();
		expect(props.onerror).not.toHaveBeenCalled();
		expect(frame.isConnected).toBe(true);
	} finally {
		hidden.mockRestore();
	}
});

it.each(['send', 'callback', 'rejection'])(
	'closes on %s failure without forwarding another payload',
	async (failure) => {
		const fail = () => {
			throw Error('private details');
		};
		const onPayload = vi.fn(failure === 'rejection' ? async () => fail() : fail);
		const { emit, send, props, frame } = await player({ payload: 'test', onPayload });
		if (failure === 'send') send.mockImplementation(fail);
		emit('ready');
		emit('payload');
		await expect.poll(() => frame.isConnected).toBe(false);
		emit('payload');
		expect(onPayload).toHaveBeenCalledTimes(failure === 'send' ? 0 : 1);
		expect(props.onerror).toHaveBeenCalledWith(expect.not.stringContaining('private details'));
	}
);
