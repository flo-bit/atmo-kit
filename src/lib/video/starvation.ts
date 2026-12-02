/** Nothing to play for this long, and playback may be started again. */
const STARVED = 10_000;
/** Segments have been arriving this long and still nothing plays: stuck. */
const STUCK = 4_000;
/** Media that arrived this recently counts as still arriving. */
const ARRIVING = 3_000;
/** Nothing has arrived for this long although the browser is online. */
const SILENT = 10_000;
/** A restart that did not bring playback back doubles the wait for the next, up to this. */
const MAX_WAIT = 60_000;
/** Playing this long means the last restart worked. */
const HEALTHY = 30_000;
/** Playing this long is a start; before it, slow loading is not a stall. */
const STARTED = 3_000;
/** A longer gap between checks means timers were suspended: frozen tab, sleeping laptop. */
const SUSPENDED = 3_000;

export type PlaybackSample = {
	now: number;
	paused: boolean;
	/** `HTMLMediaElement.readyState`: 2 or less means nothing to play beyond the current frame. */
	readyState: number;
	/** When a segment was last buffered. */
	arrivedAt: number;
	/** `navigator.onLine`. */
	online: boolean;
};

/**
 * Decides when live playback that reports no error has to be started again. `check` is
 * called about once a second and answers whether to restart now.
 *
 * Ten seconds with nothing to play are not enough: that is also what a dead network looks
 * like, and there a restart helps nobody. It takes a sign that the player itself is at
 * fault as well. Either segments have been arriving for four seconds and still nothing plays
 * (hls.js 1.7 does this after a gap longer than the live playlist: video loads, audio never
 * again), or the browser is online and nothing at all has arrived for ten seconds more.
 *
 * Nothing counts before playback has run for a few seconds (a slow start is not a stall),
 * while the video is paused, whoever paused it, or for time in which the checks did not
 * run. A restart that does not bring playback back doubles the wait for the next one, up to
 * a minute, until playback has gone well for half a minute.
 */
export function starvationWatch() {
	let last = 0;
	let starved = 0;
	let stuck = 0;
	let healthy = 0;
	let restarts = 0;
	let played = 0;
	const clear = () => {
		starved = 0;
		stuck = 0;
	};
	return {
		/** Something else is dealing with playback, e.g. a reload after a fatal error. */
		reset() {
			clear();
			last = 0;
		},
		check(sample: PlaybackSample): boolean {
			const elapsed = last ? sample.now - last : 0;
			last = sample.now;
			if (elapsed > SUSPENDED) {
				// What happened meanwhile was not seen, so it does not count either way.
				clear();
				healthy = 0;
				return false;
			}
			if (sample.paused) {
				clear();
				return false;
			}
			if (sample.readyState > 2) {
				clear();
				played += elapsed;
				healthy += elapsed;
				if (healthy >= HEALTHY) restarts = 0;
				return false;
			}
			if (played < STARTED) return false;
			healthy = 0;
			starved += elapsed;
			stuck = sample.now - sample.arrivedAt < ARRIVING ? stuck + elapsed : 0;
			const wait = Math.min(MAX_WAIT, STARVED * 2 ** restarts);
			if (starved < wait) return false;
			const silent =
				sample.online && starved >= wait + SILENT && sample.now - sample.arrivedAt >= SILENT;
			if (stuck < STUCK && !silent) return false;
			restarts += 1;
			clear();
			return true;
		}
	};
}
