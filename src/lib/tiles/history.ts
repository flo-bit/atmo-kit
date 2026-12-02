/**
 * What running tiles do to the browser's history, and how it is put back.
 *
 * History is shared by a page and every frame in it. A tile can add entries of its own
 * (`history.pushState` in its frame), and nothing in a sandbox stops that. In Chromium and
 * WebKit those entries stay behind when the frame is removed: each is a press of Back that
 * does nothing. The player also adds one entry itself while a tile is over the page, so that
 * Back closes it.
 *
 * So the first tile to start notes where the history stood, and when the last one stops the
 * page steps back to exactly there, however many entries were added in between. A step back
 * that the page cannot see (one that only moves a frame) cannot be counted, so the distance is
 * worked out instead: a fresh entry is pushed, which is then known to be the last one, and the
 * page goes back by the difference in `history.length`.
 *
 * Entries are pushed with the state the current entry has, copied as it is and never read, so
 * a router that keeps its place in `history.state` sees the same place on them. The router's
 * own way of adding an entry (SvelteKit's shallow routing, say) is not used: this component
 * would have to import the router, and it runs in apps that have another or none.
 */

const TAG = 'atmo-kit:tile';
/** How long a step back is waited for before it is taken to have done nothing. */
const STEP_MS = 800;

type NavigationLike = {
	currentEntry?: { key?: string; index?: number } | null;
	entries?: () => unknown[];
};
type Base = {
	/** Where the history stood, as an index. Never lower than the real one. */
	index: number;
	length: number;
	forward: number;
	key?: string;
	signature: string;
};
type Own = { id: string; length: number; key?: string };

const plain = (state: unknown): Record<string, unknown> | undefined =>
	state && typeof state === 'object' && !Array.isArray(state)
		? (state as Record<string, unknown>)
		: undefined;

export class TileHistory {
	#given: Window | undefined;
	#active = 0;
	#base: Base | undefined;
	#own: Own[] = [];
	#settling: Promise<void> | undefined;

	/** Made with the player, which is also rendered on a server: the window is only read in use. */
	constructor(win?: Window) {
		this.#given = win;
	}

	get #win() {
		return this.#given ?? window;
	}

	get #history() {
		return this.#win.history;
	}
	get #navigation() {
		return (this.#win as unknown as { navigation?: NavigationLike }).navigation;
	}
	/** Entries of the page's own after the current one, where the browser says. */
	#forward() {
		const nav = this.#navigation;
		const index = nav?.currentEntry?.index;
		try {
			const entries = nav?.entries?.();
			return entries && typeof index === 'number' && index >= 0
				? Math.max(0, entries.length - 1 - index)
				: 0;
		} catch {
			return 0;
		}
	}
	#key() {
		return this.#navigation?.currentEntry?.key;
	}
	#untagged(state: unknown) {
		const object = plain(state);
		if (!object || !(TAG in object)) return state;
		const rest = { ...object };
		delete rest[TAG];
		return rest;
	}
	#signature() {
		let state = '';
		try {
			state = JSON.stringify(this.#untagged(this.#history.state)) ?? '';
		} catch {
			// A state that cannot be written down is told apart by its address alone.
		}
		return `${this.#win.location.href}\n${state}`;
	}
	/** Whether the page is still on the entry the tiles started on, or one pushed here for them. */
	#here(base: Base) {
		const key = this.#key();
		if (key && base.key) return key === base.key || this.#own.some((own) => own.key === key);
		return this.#signature() === base.signature;
	}

	/** The id of the entry pushed here that the page is on, if it is on one. */
	current(): string | undefined {
		const id = plain(this.#history.state)?.[TAG];
		return typeof id === 'string' ? id : undefined;
	}

	/** A tile starts. Resolves once the history is where the last tiles left it. */
	async begin(): Promise<void> {
		this.#active++;
		while (this.#settling) await this.#settling;
		if (this.#base) return;
		const length = this.#history.length;
		const forward = this.#forward();
		this.#base = {
			// Entries after this one that the browser does not tell of make the real index
			// lower. Too high an index only ever means stepping back too little.
			index: length - 1 - forward,
			length,
			forward,
			key: this.#key(),
			signature: this.#signature()
		};
	}

	/** Adds an entry for a tile that is over the page, so that Back closes it. Returns its id. */
	push(): string {
		const history = this.#history;
		const before = history.length;
		const forward = this.#forward();
		const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
		history.pushState({ ...plain(history.state), [TAG]: id }, '');
		const base = this.#base;
		// Nothing was added since the tiles started: this entry is right after where they did.
		if (base && !this.#own.length && before === base.length && forward === base.forward)
			base.index = history.length - 2;
		this.#own.push({ id, length: history.length, key: this.#key() });
		return id;
	}

	/**
	 * Keeps Back within reach of the page while a tile is over it. Entries the tile added after
	 * `id` come first when the user goes back, and a step into one of those is the tile's
	 * alone: the page hears nothing, and Back seems dead. So when the history has grown since
	 * `id` was pushed, another entry of the page's is put on top, and the id to go by from then
	 * on is returned. Called now and then, since the page is not told when a frame adds one.
	 */
	retop(id: string | undefined): string | undefined {
		const own = this.#own.at(-1);
		if (!id || own?.id !== id || this.current() !== id) return id;
		if (this.#history.length <= own.length) return id;
		// A browser keeps only so many entries; once there, the length says nothing more.
		if (this.#own.length >= 8) return id;
		return this.push();
	}

	/**
	 * Takes back the entry `id` while its tile goes on running, when that is one step: the page
	 * is on it and nothing was added after it. Otherwise it stays until the tiles have stopped.
	 */
	async drop(id: string | undefined): Promise<void> {
		const own = this.#own.at(-1);
		if (!id || own?.id !== id || this.current() !== id || this.#history.length !== own.length)
			return;
		this.#own.pop();
		await this.#go(-1);
	}

	/** What stopping now would do to the history. */
	#plan(): 'nothing' | 'one' | 'count' {
		const base = this.#base;
		if (!base || !this.#here(base)) return 'nothing';
		const length = this.#history.length;
		// Nothing of the player's is left: clean when the page is where it started. (An entry
		// of the player's that was taken back stays ahead, as any entry one goes back from.)
		if (!this.#own.length) return length - 1 - this.#forward() === base.index ? 'nothing' : 'count';
		const last = this.#own[this.#own.length - 1];
		if (this.#own.length === 1 && length === last.length && last.length - 2 === base.index)
			return this.current() === last.id ? 'one' : 'nothing';
		return 'count';
	}

	/** Whether stopping the tiles now would step back through the history. */
	get dirty(): boolean {
		return this.#plan() !== 'nothing';
	}

	/**
	 * A tile stopped. When it was the last, the history is taken back to where the tiles
	 * started, unless `keep` (a navigation is under way: stepping back would race it).
	 */
	end({ keep = false } = {}): Promise<void> {
		this.#active = Math.max(0, this.#active - 1);
		if (this.#active > 0) return Promise.resolve();
		const plan = keep ? 'nothing' : this.#plan();
		const base = this.#base;
		this.#base = undefined;
		this.#own = [];
		if (plan === 'nothing' || !base) return this.#settling ?? Promise.resolve();
		const settling = (this.#settling ?? Promise.resolve())
			.then(() => (plan === 'one' ? this.#go(-1) : this.#count(base)))
			.catch(() => {})
			.finally(() => {
				if (this.#settling === settling) this.#settling = undefined;
			});
		this.#settling = settling;
		return settling;
	}

	async #count(base: Base) {
		const history = this.#history;
		// The page may have left since this was planned.
		if (this.#signature() !== base.signature && this.#key() !== base.key) return;
		history.pushState(this.#untagged(history.state), '');
		await this.#lengthSettled();
		// The new entry is the last, so its index is known; `base.index` is never too low.
		const steps = Math.min(history.length - 1, Math.max(1, history.length - 1 - base.index));
		await this.#go(-steps);
	}

	/**
	 * Firefox drops a removed frame's entries, and for a moment after a `pushState` still
	 * reports the length from before (up to 38 ms, measured in Firefox 159). Waits until the
	 * length has held still.
	 */
	async #lengthSettled() {
		const history = this.#history;
		let length = history.length;
		let still = 0;
		for (let waited = 0; waited < 500 && still < 80; waited += 10) {
			await new Promise((resolve) => setTimeout(resolve, 10));
			if (history.length === length) still += 10;
			else {
				length = history.length;
				still = 0;
			}
		}
	}

	/** Steps through the history and waits for the page to arrive, keeping its scroll position. */
	#go(delta: number): Promise<void> {
		const win = this.#win;
		const top = win.scrollY;
		return new Promise<void>((resolve) => {
			const done = () => {
				clearTimeout(timer);
				win.removeEventListener('popstate', done);
				// A browser that restores scroll positions itself puts the page where it was
				// when the entry was left, which can be long ago.
				if (Math.abs(win.scrollY - top) > 1) win.scrollTo(win.scrollX, top);
				resolve();
			};
			const timer = setTimeout(done, STEP_MS);
			win.addEventListener('popstate', done);
			win.history.go(delta);
		});
	}
}

let shared: TileHistory | undefined;
/** The page's one account of what its tiles did to the history. */
export const tileHistory = () => (shared ??= new TileHistory());
