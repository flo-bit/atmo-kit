import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import StreamPlayer from '../lib/streamplace/StreamPlayer.svelte';
import { createRawSnippet } from 'svelte';

const playlist = '/playground/video/sample.m3u8';

/** The live player counts time with timers and `Date.now()`; faking them skips its waits. */
const fakeClock = () =>
	vi.useFakeTimers({
		toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date']
	});

/** Moves fake time on in `step` ms until `done` holds, for at most a minute of fake time. */
async function advanceUntil(done: () => boolean, step = 1000) {
	for (let elapsed = 0; elapsed < 60_000 && !done(); elapsed += step) {
		await vi.advanceTimersByTimeAsync(step);
	}
	expect(done()).toBe(true);
}

describe('StreamPlayer', () => {
	it('plays a recording with a timeline, speed and the settings menu', async () => {
		const { container } = await render(StreamPlayer, { src: playlist, title: 'Recording' });
		const video = container.querySelector('video')!;
		await expect.element(page.getByRole('group', { name: 'Recording' })).toBeVisible();
		await expect.element(page.getByRole('slider', { name: 'Seek' })).toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: /Playback speed/ })).toBeInTheDocument();
		// The local playlist loads through the HLS engine.
		await expect.poll(() => video.readyState, { timeout: 10_000 }).toBeGreaterThan(0);

		await page.getByRole('button', { name: 'Settings' }).click({ force: true });
		const menu = page.getByRole('menu', { name: 'Settings' });
		await expect.element(menu).toBeVisible();
		// A recording has no delay to choose.
		expect(container.textContent).not.toContain('Delay');
		await page.getByRole('menuitemcheckbox', { name: 'Stats' }).click({ force: true });
		await expect.element(page.getByText('Playback', { exact: true })).toBeVisible();
		await expect.element(page.getByText('HLS', { exact: true })).toBeVisible();
	});

	it('waits for the play button without autoplay', async () => {
		const { container } = await render(StreamPlayer, { src: playlist, autoplay: false });
		const video = container.querySelector('video')!;
		await expect.poll(() => video.readyState, { timeout: 10_000 }).toBeGreaterThan(0);
		await new Promise((resolve) => setTimeout(resolve, 300));
		expect(video.paused).toBe(true);
		// The play button is offered, not a spinner.
		await expect
			.element(page.getByRole('button', { name: 'Play', exact: true }).first())
			.toBeVisible();
	});

	it('says so when a recording cannot be played, and tries again on request', async () => {
		// The engine waits 1.5, 3 and 4.5 s between its retries; only those waits are skipped.
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const { container } = await render(StreamPlayer, {
			src: '/playground/video/missing.m3u8',
			title: 'Gone'
		});
		const failed = page.getByText('This video could not be played.');
		try {
			// The engine retries a few times before giving up.
			await vi.waitFor(
				async () => {
					await vi.advanceTimersByTimeAsync(1500);
					expect(failed.query()).not.toBeNull();
				},
				{ timeout: 15_000, interval: 50 }
			);
		} finally {
			vi.useRealTimers();
		}
		await expect.element(failed).toBeVisible();
		// Not an endless spinner.
		expect(container.querySelector('.animate-spin')).toBeNull();
		expect(container.textContent).not.toContain('Reconnecting');
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.poll(() => container.textContent).not.toContain('could not be played');
	});

	it('hands volume changes back to the app', async () => {
		let volume = 0.4;
		let muted = false;
		// A playlist that never loads: nothing starts playing, so the browser's autoplay policy
		// (which would start a stream silently) stays out of this test.
		const { container } = await render(StreamPlayer, {
			src: '/playground/video/missing.m3u8',
			get volume() {
				return volume;
			},
			set volume(value) {
				volume = value;
			},
			get muted() {
				return muted;
			},
			set muted(value) {
				muted = value;
			}
		});
		const video = container.querySelector('video')!;
		await expect.poll(() => video.volume).toBe(0.4);
		await page.getByRole('button', { name: 'Mute', exact: true }).click({ force: true });
		await expect.poll(() => muted).toBe(true);
		expect(video.muted).toBe(true);
		// The volume slider writes to the element; the app hears about it.
		video.volume = 0.7;
		await expect.poll(() => volume).toBe(0.7);
	});

	it('covers an offline live channel instead of offering controls', async () => {
		const { container } = await render(StreamPlayer, {
			user: 'did:plc:abcdefghijklmnopqrstuvwx',
			live: false,
			offline: createRawSnippet(() => ({ render: () => '<p>Back on Friday</p>' }))
		});
		await expect.element(page.getByText('Back on Friday')).toBeVisible();
		// Nothing is requested for a channel that is not live.
		const video = container.querySelector('video')!;
		expect(video.srcObject).toBeNull();
		expect(video.getAttribute('src')).toBeNull();
		expect(container.querySelector('[role=slider]')).toBeNull();
		// Covered controls stay inert so keyboard focus never disappears behind the offline screen.
		expect(container.querySelector<HTMLElement>('[data-part=controls]')?.inert).toBe(true);
	});

	it('offers delay and theater mode for a live channel, and corner buttons from the page', async () => {
		class StubPeer {
			iceGatheringState = 'complete';
			connectionState = 'connected';
			localDescription = { sdp: 'offer' };
			addTransceiver() {}
			addEventListener() {}
			async createOffer() {
				return { sdp: 'offer' };
			}
			async setLocalDescription() {}
			async setRemoteDescription() {}
			async getStats() {
				return new Map();
			}
			close() {}
		}
		vi.stubGlobal('RTCPeerConnection', StubPeer);
		const fetchSpy = vi
			.spyOn(window, 'fetch')
			.mockResolvedValue(new Response('answer', { status: 201 }));
		try {
			let theater = false;
			let pressed = 0;
			const screen = await render(StreamPlayer, {
				user: 'did:plc:abcdefghijklmnopqrstuvwx',
				live: true,
				showTheater: true,
				get theater() {
					return theater;
				},
				set theater(value) {
					theater = value;
				},
				cornerControls: [{ label: 'Hide chat', icon: [], onclick: () => (pressed += 1) }]
			});
			await page.getByRole('button', { name: 'Hide chat' }).click({ force: true });
			expect(pressed).toBe(1);
			await page.getByRole('button', { name: 'Theater mode' }).click({ force: true });
			await expect.poll(() => theater).toBe(true);
			await page.getByRole('button', { name: 'Settings' }).click({ force: true });
			await expect.element(page.getByRole('menuitemradio', { name: 'Lowest' })).toBeInTheDocument();
			await expect
				.element(page.getByRole('menuitemradio', { name: 'Smoother' }))
				.toBeInTheDocument();
			// The menu is worked with the keyboard: focus starts inside, arrows move, Escape returns.
			const focused = () => document.activeElement?.textContent?.trim();
			await expect.poll(focused).toBe('Lowest');
			await userEvent.keyboard('{ArrowDown}');
			expect(focused()).toBe('Smoother');
			await userEvent.keyboard('{End}{ArrowDown}');
			expect(focused()).toBe('Lowest');
			await userEvent.keyboard('{Escape}');
			await expect.poll(() => document.querySelector('[role=menu]')).toBeNull();
			expect(document.activeElement?.getAttribute('aria-label')).toBe('Settings');
			screen.unmount();
		} finally {
			fetchSpy.mockRestore();
			vi.unstubAllGlobals();
		}
	});

	it('keeps the chosen delay ticked after falling back to HLS, says so, and returns to WebRTC', async () => {
		let works = false;
		let peers = 0;
		class StubPeer {
			iceGatheringState = 'complete';
			connectionState = 'connected';
			localDescription = { sdp: 'offer' };
			constructor() {
				peers += 1;
			}
			addTransceiver() {}
			addEventListener() {}
			async createOffer() {
				return { sdp: 'offer' };
			}
			async setLocalDescription() {}
			async setRemoteDescription() {}
			async getStats() {
				return new Map(works ? [['in', { type: 'inbound-rtp', bytesReceived: peers * 1000 }]] : []);
			}
			close() {}
		}
		vi.stubGlobal('RTCPeerConnection', StubPeer);
		// Nothing leaves the test: WHEP is refused until `works`, and HLS never loads.
		class DeadRequest extends EventTarget {
			readyState = 0;
			status = 0;
			open() {}
			setRequestHeader() {}
			abort() {}
			send() {
				setTimeout(() => this.dispatchEvent(new Event('error')), 10);
			}
		}
		vi.stubGlobal('XMLHttpRequest', DeadRequest);
		const fetchSpy = vi
			.spyOn(window, 'fetch')
			.mockImplementation(async () =>
				works ? new Response('answer', { status: 201 }) : new Response('no', { status: 400 })
			);
		fakeClock();
		try {
			let delay: 'low' | 'smooth' = 'low';
			const screen = await render(StreamPlayer, {
				user: 'did:plc:abcdefghijklmnopqrstuvwx',
				live: true,
				get delay() {
					return delay;
				},
				set delay(value) {
					delay = value;
				}
			});
			const settings = page.getByRole('button', { name: 'Settings' });
			await settings.click({ force: true });
			const lowest = page.getByRole('menuitemradio', { name: 'Lowest' });
			const note = page.getByText('Lowest is not working right now');
			await expect.element(lowest).toHaveAttribute('aria-checked', 'true');
			expect(note.query()).toBeNull();
			// Four refused requests, about ten seconds: the player goes over to HLS.
			await advanceUntil(() => note.query() !== null);
			// The viewer's choice is still the one ticked, and is not written over.
			await expect.element(lowest).toHaveAttribute('aria-checked', 'true');
			expect(delay).toBe('low');
			const before = peers;
			// Back online a while later, with WebRTC working again.
			await vi.advanceTimersByTimeAsync(15_500);
			expect(peers).toBe(before);
			works = true;
			window.dispatchEvent(new Event('online'));
			await advanceUntil(() => note.query() === null, 500);
			// One session: the one that was tried is the one that plays.
			expect(peers).toBe(before + 1);
			screen.unmount();
		} finally {
			vi.useRealTimers();
			fetchSpy.mockRestore();
			vi.unstubAllGlobals();
		}
	});

	it('keeps playing when `live` drops while media still arrives, and stops once it does not', async () => {
		let bytes = 0;
		let flowing = true;
		let closed = 0;
		class StubPeer {
			iceGatheringState = 'complete';
			connectionState = 'connected';
			localDescription = { sdp: 'offer' };
			addTransceiver() {}
			addEventListener() {}
			async createOffer() {
				return { sdp: 'offer' };
			}
			async setLocalDescription() {}
			async setRemoteDescription() {}
			async getStats() {
				if (flowing) bytes += 1000;
				// A session opened after the stream ended receives nothing at all.
				return new Map([['in', { type: 'inbound-rtp', bytesReceived: flowing ? bytes : 0 }]]);
			}
			close() {
				closed += 1;
			}
		}
		vi.stubGlobal('RTCPeerConnection', StubPeer);
		const fetchSpy = vi
			.spyOn(window, 'fetch')
			.mockResolvedValue(new Response('answer', { status: 201 }));
		fakeClock();
		try {
			const props = {
				user: 'did:plc:stillreceivingmedia00000',
				live: true,
				offline: createRawSnippet(() => ({ render: () => '<p>Gone for today</p>' }))
			};
			const screen = await render(StreamPlayer, props);
			// Media is arriving (the engine looks every two seconds).
			await vi.advanceTimersByTimeAsync(5000);
			// The channel's socket drops and the page says "not live": the video is fine.
			await screen.rerender({ ...props, live: false });
			await vi.advanceTimersByTimeAsync(12_000);
			expect(page.getByText('Gone for today').query()).toBeNull();
			expect(closed).toBe(0);
			// The stream really ends: nothing arrives any more.
			flowing = false;
			const gone = page.getByText('Gone for today');
			await advanceUntil(() => gone.query() !== null);
			await expect.element(gone).toBeVisible();
			// The engine may have tried one reconnect of its own before the player let go.
			expect(closed).toBeGreaterThan(0);
			screen.unmount();
		} finally {
			vi.useRealTimers();
			fetchSpy.mockRestore();
			vi.unstubAllGlobals();
		}
	});

	it('ignores page-wide shortcuts while typing inside a shadow DOM input', async () => {
		let theater = false;
		let muted = false;
		await render(StreamPlayer, {
			src: playlist,
			autoplay: false,
			shortcuts: 'page',
			showTheater: true,
			get theater() {
				return theater;
			},
			set theater(value) {
				theater = value;
			},
			get muted() {
				return muted;
			},
			set muted(value) {
				muted = value;
			}
		});
		const host = document.createElement('div');
		const shadow = host.attachShadow({ mode: 'open' });
		const input = document.createElement('input');
		shadow.append(input);
		document.body.append(host);
		try {
			input.focus();
			await userEvent.keyboard('mt');
			expect(muted).toBe(false);
			expect(theater).toBe(false);
			expect(input.value).toBe('mt');
		} finally {
			host.remove();
		}
	});
});
