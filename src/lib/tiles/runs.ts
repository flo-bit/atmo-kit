/**
 * Which tiles run, for a cap on how many do at once. Every running tile is a process or two
 * of the browser's. A tile the user starts always starts: when the cap is reached, room is
 * made by the one that has been out of view longest, or, when all are in view, by the one
 * that was started first.
 */
export class TileRuns<Key> {
	#runs = new Map<Key, { started: number; visible: boolean; since: number }>();
	#order = 0;
	readonly max: number;

	constructor(max: number) {
		this.max = Math.max(1, Math.floor(max) || 1);
	}

	get size() {
		return this.#runs.size;
	}
	has(key: Key) {
		return this.#runs.has(key);
	}

	/** Registers a tile that is being started, and returns the tiles to stop for it. */
	start(key: Key, now = Date.now()): Key[] {
		this.#runs.delete(key);
		const stopped: Key[] = [];
		while (this.#runs.size >= this.max) {
			let pick: Key | undefined;
			let best: number[] | undefined;
			for (const [other, run] of this.#runs) {
				// Out of view before in view; then longest out of view, or first started.
				const rank = run.visible ? [1, run.started, 0] : [0, run.since, run.started];
				if (!best || compare(rank, best) < 0) {
					best = rank;
					pick = other;
				}
			}
			if (pick === undefined) break;
			this.#runs.delete(pick);
			stopped.push(pick);
		}
		this.#runs.set(key, { started: this.#order++, visible: true, since: now });
		return stopped;
	}

	/** A running tile came into view or left it. */
	seen(key: Key, visible: boolean, now = Date.now()) {
		const run = this.#runs.get(key);
		if (!run || run.visible === visible) return;
		run.visible = visible;
		run.since = now;
	}

	end(key: Key) {
		this.#runs.delete(key);
	}
}

function compare(a: number[], b: number[]) {
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
	return 0;
}
