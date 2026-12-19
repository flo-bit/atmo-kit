import { expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import TileConfirmation from '../lib/tiles/TileConfirmation.svelte';
import { render } from 'vitest-browser-svelte';
import '../routes/layout.css';
import TilePlayer from '../lib/tiles/TilePlayer.svelte';
import { parseTilePointer } from '../lib/tiles/pointer.js';
import { fakeHost } from './fake-tile-host.js';
import type { TileAtproto } from '../lib/tiles/atproto.js';
import { createTileHost, type TileHost } from '../lib/tiles/host.js';

const account = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const pointer = parseTilePointer({
	uri: `at://${account}/ing.dasl.masl/demo`,
	cid: 'b' + 'a'.repeat(58)
})!;
const target = { collection: 'app.example.answer', rkey: 'answer' };
const atproto: TileAtproto = { network: 'standard', account, access: 'context', params: {} };
const support = { supported: true, contained: true };

it('uses the supplied AT transport only on an explicit standard host', async () => {
	const missing = async () => new Response(null, { status: 404 });
	const fallback = vi.spyOn(globalThis, 'fetch').mockImplementation(missing);
	const atFetch = vi.fn<typeof fetch>(missing);
	try {
		for (const network of [undefined, 'none', 'standard'] as const) {
			const host = createTileHost({
				loadDomain: 'load.example.com',
				network,
				verifyIsolation: async () => true,
				atFetch
			});
			await expect(host.load(pointer)).rejects.toMatchObject({ code: 'record-invalid' });
			await expect(
				host.load({ ...pointer, cid: 'bafyrei' + 'a'.repeat(52) })
			).rejects.toMatchObject({ code: 'not-found' });
			expect(atFetch).toHaveBeenCalledTimes(network === 'standard' ? 1 : 0);
		}
		expect(fallback).toHaveBeenCalledTimes(2);
		expect(atFetch).toHaveBeenCalledWith(
			`https://plc.directory/${account}`,
			expect.objectContaining({
				credentials: 'omit',
				referrerPolicy: 'no-referrer',
				redirect: 'error',
				signal: expect.any(AbortSignal)
			})
		);
	} finally {
		fallback.mockRestore();
	}
});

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

it('refuses a pinned pointer belonging to another DID before loading a trusted event', async () => {
	const author = 'did:plc:izttpdp3l6vss5crelt5kcux';
	const cid = 'bafyrei' + 'a'.repeat(52);
	const space = `at:space/${author}/community.lexicon.calendar.collection/party`;
	const value = { $type: 'community.lexicon.calendar.event' };
	const params = { space, record: `${space}/${author}/${value.$type}/party`, cid, value };
	const { host, calls } = fakeHost();
	const onerror = vi.fn();
	await render(TilePlayer, {
		pointer: { ...pointer, cid },
		host: { ...host, network: 'standard' },
		atproto: { ...atproto, trustedEventAuthor: author, params },
		viewport: true,
		support,
		onerror
	});
	expect(onerror).toHaveBeenCalledOnce();
	expect(calls.load).toBe(0);
});

it.each(['host', 'preset', 'wrong CID', 'wrong publisher', 'revoked before ready'])(
	'binds trusted event context to the pinned player: %s',
	async (scenario) => {
		const author = scenario === 'host' ? pointer.did : 'did:web:host.example';
		const trustedTilePublisher = scenario === 'host' ? undefined : pointer.did;
		const cid = 'bafyrei' + 'a'.repeat(52);
		const space = `at:space/${author}/community.lexicon.calendar.collection/party`;
		const value = { $type: 'community.lexicon.calendar.event', name: 'Dinner' };
		const params = { space, record: `${space}/${author}/${value.$type}/party`, cid, value };
		const frame = document.createElement('iframe');
		const tile = Object.assign(new EventTarget(), {
			manifest: { protocols: { atproto: {} } },
			cid: scenario === 'wrong CID' ? 'bafyrei' + 'b'.repeat(51) + 'a' : cid,
			url: scenario === 'wrong publisher' ? pointer.uri.replace(pointer.did, author) : pointer.uri,
			renderContent: () => frame,
			sendProtocol: vi.fn(),
			close: async () => frame.remove()
		});
		const kit = { refusable: [], guardFocus: () => ({ stop: vi.fn() }) };
		const host: TileHost = {
			...fakeHost().host,
			network: 'standard',
			scrollGuard: false,
			load: vi.fn().mockResolvedValue({ tile, kit })
		};
		const props = {
			pointer: { ...pointer, cid },
			host,
			support,
			viewport: true,
			onerror: vi.fn(),
			onready: vi.fn(),
			atproto: { ...atproto, trustedEventAuthor: author, trustedTilePublisher, params }
		};
		const { rerender } = await render(TilePlayer, props);
		if (scenario === 'wrong CID' || scenario === 'wrong publisher') {
			await expect.poll(() => props.onerror.mock.calls.length).toBe(1);
			expect(frame.isConnected).toBe(false);
			expect(tile.sendProtocol).not.toHaveBeenCalled();
			expect(props.onready).not.toHaveBeenCalled();
			return;
		}
		await expect.poll(() => frame.isConnected).toBe(true);
		tile.dispatchEvent(new Event('load'));
		if (scenario === 'revoked before ready') {
			await rerender({ ...props, atproto: { ...props.atproto, trustedTilePublisher: undefined } });
			await expect.poll(() => frame.isConnected).toBe(false);
		}
		tile.dispatchEvent(
			Object.assign(new Event('protocol'), { protocol: 'atproto', kind: 'ready' })
		);
		if (scenario === 'revoked before ready') {
			expect(props.onready).not.toHaveBeenCalled();
			expect(tile.sendProtocol).not.toHaveBeenCalled();
			return;
		}
		expect(tile.sendProtocol).toHaveBeenCalledWith(
			'atproto',
			'context',
			expect.objectContaining({ params })
		);
		expect(props.onready).toHaveBeenCalledOnce();
		const revoke =
			scenario === 'host' ? { trustedEventAuthor: undefined } : { trustedTilePublisher: undefined };
		await rerender({ ...props, atproto: { ...props.atproto, ...revoke } });
		await expect.poll(() => frame.isConnected).toBe(false);
	}
);

it('keeps an unconnected viewport closed without a poster or play button', async () => {
	const { host, calls } = fakeHost();
	const onerror = vi.fn();
	const { container } = await render(TilePlayer, {
		host,
		pointer,
		viewport: true,
		onerror,
		support
	});
	expect(container.querySelector('button, iframe')).toBeNull();
	expect(container.querySelector('[role=alert]')).not.toBeNull();
	expect(onerror).toHaveBeenCalledOnce();
	expect(calls.load).toBe(0);
});

it('requires visible user activation for sign-in and aborts on hide before frame teardown', async () => {
	const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
	const activation = vi.spyOn(navigator.userActivation, 'isActive', 'get').mockReturnValue(false);
	try {
		const scope = 'repo:app.example.answer?action=delete';
		const frame = document.createElement('iframe');
		const tile = Object.assign(new EventTarget(), {
			manifest: { protocols: { atproto: { scopes: [scope] } } },
			cid: pointer.cid,
			url: pointer.uri,
			renderContent: () => frame,
			sendProtocol: vi.fn(),
			close: async () => frame.remove()
		});
		const kit = { refusable: [], guardFocus: () => ({ stop: vi.fn() }) };
		const host: TileHost = {
			...fakeHost().host,
			network: 'standard',
			scrollGuard: false,
			closeAfterHidden: 0,
			load: vi.fn().mockResolvedValue({ tile, kit })
		};
		const prompt = vi.fn<(signal: AbortSignal) => Promise<never>>(() => new Promise(() => {}));
		const props = {
			pointer,
			host,
			support,
			viewport: true,
			atproto: { ...atproto, account: undefined, signIn: { scope, prompt } }
		};
		const { rerender } = await render(TilePlayer, props);
		await expect.poll(() => frame.isConnected).toBe(true);
		tile.dispatchEvent(new Event('load'));
		tile.dispatchEvent(
			Object.assign(new Event('protocol'), { protocol: 'atproto', kind: 'ready' })
		);
		const ask = (id: string, activated = true) =>
			tile.dispatchEvent(
				Object.assign(new Event('protocol'), {
					protocol: 'atproto',
					kind: 'access-request',
					payload: { id, scopes: [scope] },
					dock: { activated }
				})
			);
		ask('inactive');
		activation.mockReturnValue(true);
		ask('dock', false);
		hidden.mockReturnValue(true);
		ask('hidden');
		expect(prompt).not.toHaveBeenCalled();
		hidden.mockReturnValue(false);
		ask('active');
		expect(prompt).toHaveBeenCalledOnce();
		const messages = tile.sendProtocol.mock.calls.length;
		await rerender({ ...props, title: 'Updated title' });
		expect(prompt.mock.calls[0][0].aborted).toBe(false);
		expect(tile.sendProtocol).toHaveBeenCalledTimes(messages);
		hidden.mockReturnValue(true);
		document.dispatchEvent(new Event('visibilitychange'));
		expect(prompt.mock.calls[0][0].aborted).toBe(true);
		await expect.poll(() => frame.isConnected).toBe(false);
		hidden.mockReturnValue(false);
		document.dispatchEvent(new Event('visibilitychange'));
		await expect.poll(() => frame.isConnected).toBe(true);
		tile.dispatchEvent(
			Object.assign(new Event('protocol'), { protocol: 'atproto', kind: 'ready' })
		);
		ask('resume');
		expect(tile.sendProtocol).toHaveBeenLastCalledWith('atproto', 'access-result', {
			id: 'resume',
			result: 'deferred'
		});
		expect(prompt).toHaveBeenCalledOnce();
	} finally {
		hidden.mockRestore();
		activation.mockRestore();
	}
});

it('fills the viewport with only the frame and resumes a fresh session without replaying writes', async () => {
	const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
	const activation = vi.spyOn(navigator.userActivation, 'isActive', 'get').mockReturnValue(true);
	const visibility = (value: boolean) => {
		hidden.mockReturnValue(value);
		document.dispatchEvent(new Event('visibilitychange'));
	};
	try {
		const kit = {
			refusable: [],
			tileSize: vi.fn(),
			engage: vi.fn(),
			guardFocus: vi.fn(() => ({ stop: vi.fn() }))
		};
		const makeTile = () => {
			const frame = document.createElement('iframe');
			frame.style.cssText = 'display:block;border:none;height:120px';
			const tile = Object.assign(new EventTarget(), {
				manifest: {
					name: 'Custom',
					sizing: { aspectRatio: 2, maxHeight: 120 },
					protocols: { atproto: { scopes: ['repo:app.example.answer?action=delete'] } }
				},
				cid: pointer.cid,
				url: pointer.uri,
				renderContent: () => frame,
				sendProtocol: vi.fn(),
				close: vi.fn(async () => frame.remove())
			});
			const send = (kind: string, payload?: unknown, activated = true) =>
				tile.dispatchEvent(
					Object.assign(new Event('protocol'), {
						kind,
						protocol: 'atproto',
						payload,
						dock: { activated }
					})
				);
			return { tile, frame, send };
		};
		const first = makeTile(),
			second = makeTile();
		const load = vi
			.fn()
			.mockResolvedValueOnce({ tile: first.tile, kit })
			.mockResolvedValueOnce({ tile: second.tile, kit });
		const host: TileHost = {
			...fakeHost().host,
			network: 'standard',
			scrollGuard: false,
			closeAfterHidden: 0,
			load
		};
		const commit = vi.fn(async () => {});
		const policy: TileAtproto = {
			...atproto,
			access: 'write',
			write: { ...target, describe: () => 'Remove?', commit }
		};
		const onstop = vi.fn(),
			onerror = vi.fn(),
			onplay = vi.fn();
		const props = {
			pointer,
			atproto: policy,
			host,
			viewport: true,
			support,
			onready: vi.fn(),
			onstop,
			onerror,
			onplay
		};
		const { container, rerender } = await render(TilePlayer, props);
		await expect.poll(() => first.frame.isConnected).toBe(true);
		const rect = first.frame.getBoundingClientRect();
		expect([rect.x, rect.y, rect.width, rect.height]).toEqual([
			0,
			0,
			window.innerWidth,
			window.innerHeight
		]);
		expect(first.frame.hasAttribute('title')).toBe(false);
		expect(container.textContent?.trim()).toBe('');
		expect(container.querySelector('dialog,button,header')).toBeNull();
		expect(kit.tileSize).not.toHaveBeenCalled();
		expect(kit.engage).not.toHaveBeenCalled();
		expect(kit.guardFocus).toHaveBeenCalledWith(first.tile, first.frame, {
			tabOrder: 'keep',
			pick: false
		});
		first.tile.dispatchEvent(new Event('load'));
		first.tile.dispatchEvent(
			Object.assign(new Event('protocol'), { protocol: 'data', kind: 'ready' })
		);
		expect(props.onready).not.toHaveBeenCalled();
		first.send('ready');
		expect(props.onready).toHaveBeenCalledOnce();
		first.send('ready');
		expect(props.onready).toHaveBeenCalledOnce();
		const request = { op: 'deleteRecord', args: target, id: 'first' };
		first.send('request', { ...request, id: 'inactive' }, false);
		expect(first.tile.sendProtocol).toHaveBeenCalledWith(
			'atproto',
			'result',
			expect.objectContaining({ result: 'declined' })
		);
		first.send('request', request);
		await expect.element(page.getByRole('dialog', { name: 'Confirm change' })).toBeVisible();
		visibility(true);
		await expect.poll(() => first.frame.isConnected).toBe(false);
		expect(container.querySelector('dialog')).toBeNull();
		expect(onstop).not.toHaveBeenCalled();
		await rerender({ ...props, atproto: { ...policy, params: { updated: true } } });
		visibility(false);
		await expect.poll(() => second.frame.isConnected).toBe(true);
		expect(load).toHaveBeenLastCalledWith(pointer, { pinned: true });
		second.send('ready');
		second.tile.dispatchEvent(new Event('load'));
		expect(props.onready).toHaveBeenCalledOnce();
		expect(second.tile.sendProtocol).toHaveBeenCalledWith(
			'atproto',
			'context',
			expect.objectContaining({ params: { updated: true }, rev: 1 })
		);
		activation.mockReturnValue(false);
		second.send('request', request);
		expect(container.querySelector('dialog')).toBeNull();
		expect(commit).not.toHaveBeenCalled();
		expect(onplay).toHaveBeenCalledOnce();
		expect(onerror).not.toHaveBeenCalled();
		visibility(true);
		await rerender({ ...props, playable: false });
		visibility(false);
		expect(load).toHaveBeenCalledTimes(2);
		expect(onstop).toHaveBeenCalledOnce();
	} finally {
		hidden.mockRestore();
		activation.mockRestore();
	}
});

const details = {
	title: 'Are you going?',
	subject: '<b>Party</b>',
	message: '',
	confirmLabel: 'I’m going',
	cancelLabel: 'Not now',
	accountHandle: 'flo-bit.dev'
};

it('separates plain event text from the host identity, scope and armed action', async () => {
	const answer = vi.fn();
	await render(TileConfirmation, { text: details, account, answer });
	const dialog = page.getByRole('dialog', { name: details.title });
	await expect.element(dialog).toHaveTextContent(details.subject);
	await expect.element(dialog).toHaveTextContent('@flo-bit.dev · Public');
	expect(dialog.element().querySelectorAll('p')).toHaveLength(2);
	await expect.element(page.getByRole('button', { name: details.cancelLabel })).toHaveFocus();
	const allow = page.getByRole('button', { name: details.confirmLabel });
	await expect.element(allow).toBeDisabled();
	await expect.element(allow).toBeEnabled();
	await allow.click();
	expect(answer).toHaveBeenCalledWith(true);
});

it('shows the Space and DID without a usable handle and declines on Escape', async () => {
	const answer = vi.fn();
	const space = `at:space/${account}/community.lexicon.calendar.collection/party`;
	const text = {
		...details,
		accountHandle: 'handle.invalid',
		message: 'Only members can see your answer.'
	};
	await render(TileConfirmation, { text, account, space, answer });
	const dialog = page.getByRole('dialog');
	await expect.element(dialog).toHaveTextContent(`${account} · Space: ${space}`);
	await expect.element(dialog).toHaveTextContent(text.message);
	await userEvent.keyboard('{Escape}');
	await expect.poll(() => answer.mock.calls).toEqual([[false]]);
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
