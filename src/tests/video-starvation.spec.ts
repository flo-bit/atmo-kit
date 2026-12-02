import { expect, it } from 'vitest';
import { starvationWatch, type PlaybackSample } from '../lib/video/starvation.js';

type Second = {
	paused?: boolean;
	readyState: number;
	arriving: boolean;
	online?: boolean;
	skip?: number;
};

/** Feeds the watch one sample a second and reports the seconds at which it asked to restart. */
function run(seconds: number, at: (second: number) => Second) {
	const watch = starvationWatch();
	const restarts: number[] = [];
	let now = 1_000_000;
	let arrivedAt = now;
	for (let second = 0; second < seconds; second++) {
		const { skip = 0, arriving, paused = false, online = true, readyState } = at(second);
		now += 1000 + skip;
		if (arriving) arrivedAt = now;
		const sample: PlaybackSample = { now, paused, readyState, arrivedAt, online };
		if (watch.check(sample)) restarts.push(second);
	}
	return restarts;
}

const playing = { readyState: 4, arriving: true };
/** hls.js 1.7 after a gap: segments keep arriving and nothing plays. */
const stuck = { readyState: 1, arriving: true };
/** Nothing to play and nothing arriving. */
const dry = { readyState: 2, arriving: false };

it('restarts playback that stays stuck although video is buffered ahead', () => {
	// 30 s fine, 12 s without network, then stuck for good.
	const restarts = run(60, (s) => (s < 30 ? playing : s < 42 ? { ...dry, online: false } : stuck));
	// Four seconds of evidence after the network is back, not the moment it returns.
	expect(restarts).toEqual([45]);
});

it('leaves a short stall alone', () => {
	expect(run(120, (s) => (s % 30 > 20 ? dry : playing))).toEqual([]);
	// Media that arrives and then plays within a few seconds is hls.js recovering by itself.
	expect(run(60, (s) => (s < 20 ? playing : s < 31 ? dry : s < 34 ? stuck : playing))).toEqual([]);
});

it('does not restart while the network is down, however long', () => {
	expect(run(300, (s) => (s < 10 ? playing : { ...dry, online: false }))).toEqual([]);
});

it('restarts when nothing arrives although the browser is online, and backs off', () => {
	const restarts = run(400, (s) => (s < 10 ? playing : dry));
	// After 20 s, then 30, 50 and 70 s apart: never a loop.
	expect(restarts).toEqual([29, 59, 109, 179, 249, 319, 389]);
});

it('never restarts a paused video, a slow start, or a page whose timers were suspended', () => {
	// Paused by the viewer, or by the browser in a hidden tab.
	expect(run(120, (s) => (s < 10 ? playing : { ...stuck, paused: true }))).toEqual([]);
	// Not started yet: autoplay refused, or the first segments are slow.
	expect(run(120, () => stuck)).toEqual([]);
	expect(run(120, (s) => (s === 3 ? playing : stuck))).toEqual([]);
	// A frozen tab or a sleeping laptop: checks a minute apart are not sixty starved seconds.
	expect(run(30, (s) => (s < 10 ? playing : { ...stuck, skip: 60_000 }))).toEqual([]);
	// After waking, the count starts again from nothing.
	const woke = run(40, (s) => (s < 10 ? playing : s === 10 ? { ...stuck, skip: 60_000 } : stuck));
	expect(woke).toEqual([20]);
});

it('doubles the wait while restarts do not help, and forgets them once playback is healthy', () => {
	const still = run(200, (s) => (s < 10 ? playing : stuck));
	expect(still).toEqual([19, 39, 79, 139, 199]);
	// A restart that worked: the next stall is treated like the first.
	const twice = run(120, (s) => (s < 10 ? playing : s < 21 ? stuck : s < 60 ? playing : stuck));
	expect(twice).toEqual([19, 69, 89]);
});
