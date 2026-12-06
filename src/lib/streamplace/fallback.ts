/** HLS has to play well this long before WebRTC is tried again the first time. */
const FIRST_WAIT = 60_000;
/** Each try that did not last doubles the wait, up to this. */
const MAX_WAIT = 10 * 60_000;
/** WebRTC playing this long counts as working again. */
const SETTLED = 60_000;
/** Tries are at least this far apart, whatever asks for them. */
const MIN_GAP = 15_000;

/**
 * Decides when a player that fell back from WebRTC to HLS tries WebRTC again.
 *
 * It tries after HLS has played well for a minute, and when the browser reports it is back
 * online. A try that fails, or WebRTC that fails again before it has played for a minute,
 * doubles the wait (two minutes, four, up to ten), so the player cannot flap between the
 * two. Time counts only while `tick` says HLS is playing.
 */
export function webrtcReturn() {
	let failures = 0;
	let played = 0;
	let settled = 0;
	let lastTry = -Infinity;
	const wait = () => Math.min(MAX_WAIT, FIRST_WAIT * 2 ** Math.max(0, failures - 1));
	return {
		/** WebRTC gave up, or a try found it still not working. */
		failed(now: number) {
			failures += 1;
			played = 0;
			settled = 0;
			lastTry = now;
		},
		/** Call about once a second while on HLS; answers whether to try WebRTC now. */
		tick(now: number, elapsed: number, playing: boolean): boolean {
			if (playing) played += elapsed;
			return played >= wait() && now - lastTry >= MIN_GAP;
		},
		/** The browser is back online; answers whether to try WebRTC now. */
		online(now: number): boolean {
			return now - lastTry >= MIN_GAP;
		},
		/** A try has started. */
		trying(now: number) {
			lastTry = now;
			played = 0;
		},
		/** Call about once a second while WebRTC plays: a minute of it clears the failures. */
		playing(elapsed: number) {
			settled += elapsed;
			if (settled >= SETTLED) failures = 0;
		},
		/** A new stream, or the viewer chose again: start from nothing. */
		reset() {
			failures = played = settled = 0;
			lastTry = -Infinity;
		}
	};
}
