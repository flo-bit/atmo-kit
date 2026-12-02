import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const control = vi.hoisted(() => ({ fail: true, loads: 0, created: 0 }));
vi.mock('hls.js', () => {
	control.loads += 1;
	if (control.fail) throw new Error('Failed to fetch dynamically imported module');
	return {
		default: class {
			static isSupported = () => true;
			static Events = { FRAG_BUFFERED: 'buffered', MANIFEST_PARSED: 'parsed', ERROR: 'error' };
			static ErrorTypes = { MEDIA_ERROR: 'media' };
			constructor() {
				control.created += 1;
			}
			on() {}
			loadSource() {}
			startLoad() {}
			attachMedia() {}
			destroy() {}
		}
	};
});

class Video extends EventTarget {
	removeAttribute() {}
	load() {}
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('loads hls.js again when it could not be fetched, instead of giving up on a live stream', async () => {
	const { startHls } = await import('../lib/video/engines.js');
	const onfail = vi.fn();
	const onwaiting = vi.fn();
	const engine = startHls(
		new Video() as unknown as HTMLVideoElement,
		'https://n.example/live.m3u8',
		{ onfail, onwaiting },
		{ live: true }
	);
	// Falling back from WebRTC with the network down: the player's own code cannot load.
	await vi.advanceTimersByTimeAsync(5000);
	expect(control.loads).toBeGreaterThan(1);
	expect(onwaiting).toHaveBeenCalledWith('network');
	expect(onfail).not.toHaveBeenCalled();
	expect(control.created).toBe(0);
	control.fail = false;
	await vi.advanceTimersByTimeAsync(8000);
	expect(control.created).toBe(1);
	expect(onfail).not.toHaveBeenCalled();
	engine.destroy();
});
