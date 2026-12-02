import { expect, it } from 'vitest';
import { webrtcReturn } from '../lib/streamplace/fallback.js';

/**
 * Runs a player through `seconds` on HLS after a WebRTC failure at 0 and reports when it tried
 * WebRTC again. Every try fails unless `works` says otherwise.
 */
function tries(seconds: number, options: { playing?: (s: number) => boolean; online?: number[] }) {
	const state = webrtcReturn();
	const at: number[] = [];
	state.failed(0);
	for (let s = 1; s <= seconds; s++) {
		const now = s * 1000;
		const wants =
			state.tick(now, 1000, options.playing?.(s) ?? true) ||
			(options.online?.includes(s) ? state.online(now) : false);
		if (!wants) continue;
		at.push(s);
		state.trying(now);
		state.failed(now);
	}
	return at;
}

it('tries WebRTC again after a minute of HLS playing well, then less and less often', () => {
	// 1 min, then 2, 4, 8 and from there every 10 minutes.
	expect(tries(3600, {})).toEqual([60, 180, 420, 900, 1500, 2100, 2700, 3300]);
});

it('counts only time in which HLS plays', () => {
	expect(tries(200, { playing: () => false })).toEqual([]);
	// Stalled for the first 100 s: the minute starts after that.
	expect(tries(200, { playing: (s) => s > 100 })).toEqual([160]);
});

it('tries at once when the browser is back online, but not twice in a row', () => {
	expect(tries(59, { online: [20] })).toEqual([20]);
	// Right after the failure, and a burst of online events: one try.
	expect(tries(59, { online: [5, 30, 31, 32, 40] })).toEqual([30]);
});

it('keeps the longer wait when WebRTC comes back only briefly, and forgets it after a minute', () => {
	const state = webrtcReturn();
	const wait = () => {
		for (let s = 1; s <= 3600; s++) if (state.tick(s * 1000 + 1e7, 1000, true)) return s;
	};
	state.failed(0);
	expect(wait()).toBe(60);
	// The try works, WebRTC plays 20 s and fails again: that was a second failure.
	state.trying(1e7);
	for (let s = 0; s < 20; s++) state.playing(1000);
	state.failed(1e7);
	expect(wait()).toBe(120);
	// This time it holds for a minute: the next failure is a first one again.
	state.trying(1e7);
	for (let s = 0; s < 60; s++) state.playing(1000);
	state.failed(1e7);
	expect(wait()).toBe(60);
	// The viewer choosing a delay, or another stream, starts from nothing.
	state.failed(1e7);
	state.failed(1e7);
	state.reset();
	state.failed(1e7);
	expect(wait()).toBe(60);
});
