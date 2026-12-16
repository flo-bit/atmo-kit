import { expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../routes/layout.css';
import TilePlayer from '../lib/tiles/TilePlayer.svelte';
import { parseTilePointer } from '../lib/tiles/pointer.js';
import { fakeHost } from './fake-tile-host.js';
import type { TileAtproto } from '../lib/tiles/atproto.js';
import type { TileHost } from '../lib/tiles/host.js';

const account = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const pointer = parseTilePointer({
	uri: `at://${account}/ing.dasl.masl/demo`,
	cid: 'b' + 'a'.repeat(58)
})!;
const target = { collection: 'app.example.answer', rkey: 'answer' };
const atproto: TileAtproto = { network: 'standard', account, access: 'context', params: {} };
const support = { supported: true, contained: true };

it('refuses autoplay without an explicit network policy or a pinned pointer', async () => {
	const { host, calls } = fakeHost();
	const onerror = vi.fn();
	await render(TilePlayer, { host, pointer, atproto, autoplay: true, onerror, support });
	await render(TilePlayer, {
		host: { ...host, network: 'standard' },
		pointer: { ...pointer, cid: undefined },
		atproto,
		autoplay: true,
		onerror,
		support
	});
	expect(onerror).toHaveBeenCalledTimes(2);
	expect(calls.load).toBe(0);
});

it('confirms outside the frame, never opens links, and revokes a pending request on account change', async () => {
	const frame = document.createElement('iframe');
	const close = vi.fn(async () => {
		frame.remove();
	});
	const tile = Object.assign(new EventTarget(), {
		manifest: { protocols: { atproto: { scopes: ['repo:app.example.answer?action=delete'] } } },
		cid: pointer.cid,
		url: pointer.uri,
		renderContent: vi.fn(() => frame),
		close,
		sendProtocol: vi.fn()
	});
	const stop = () => {};
	const kit = {
		refusable: [],
		tileSize: () => ({ stop, setLimits: stop }),
		tileLinks: vi.fn(),
		guardFocus: () => ({ stop }),
		engage: () => ({ stop })
	};
	const load = vi.fn(async () => ({ tile, kit }));
	const host: TileHost = {
		...fakeHost().host,
		network: 'standard',
		scrollGuard: false,
		load: load as unknown as TileHost['load']
	};
	const commit = vi.fn(async () => {});
	const policy: TileAtproto = {
		...atproto,
		access: 'write',
		write: { ...target, describe: () => 'Remove answer?', commit }
	};
	const props = { pointer, atproto: policy, host, autoplay: true, support };
	const { rerender } = await render(TilePlayer, props);
	await expect.poll(() => frame.isConnected).toBe(true);
	expect(load).toHaveBeenCalledWith(pointer, { pinned: true });
	expect(kit.tileLinks).not.toHaveBeenCalled();
	expect(frame.referrerPolicy).toBe('no-referrer');
	expect(tile.renderContent).toHaveBeenCalledWith(
		expect.any(Number),
		expect.objectContaining({ credentialless: true, sandbox: 'allow-scripts allow-same-origin' })
	);
	const send = (kind: string, payload?: unknown) =>
		tile.dispatchEvent(
			Object.assign(new Event('protocol'), { kind, protocol: 'atproto', payload })
		);
	send('ready');
	const ask = (id: string) => send('request', { op: 'deleteRecord', args: target, id });
	ask('cancel');
	const modal = page.getByRole('dialog', { name: 'Confirm change' });
	await expect.element(modal).toBeVisible();
	await expect.element(modal).toHaveTextContent(account);
	const allow = page.getByRole('button', { name: 'Confirm', exact: true });
	await expect.element(allow).toBeDisabled();
	await page.getByRole('button', { name: 'Cancel' }).click();
	expect(commit).not.toHaveBeenCalled();
	ask('ok');
	await expect.element(allow).toBeEnabled();
	await allow.click();
	expect(commit).toHaveBeenCalledTimes(1);
	await rerender({ ...props, atproto: { ...policy, params: { rsvp: null } } });
	expect(tile.sendProtocol).toHaveBeenCalledWith(
		'atproto',
		'context',
		expect.objectContaining({ rev: 2, params: { rsvp: null } })
	);
	ask('stop');
	await expect.element(modal).toBeVisible();
	await rerender({ ...props, atproto: { ...policy, account: undefined } });
	await expect.element(modal).not.toBeInTheDocument();
	expect(close).toHaveBeenCalledTimes(1);
	expect(commit).toHaveBeenCalledTimes(1);
});
