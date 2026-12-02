/**
 * Tells the scroll guards of running tiles which moves of the page are the page's own.
 *
 * The loader's scroll guard takes back a move of the page that nothing explains and that ends
 * at a tile. A page's own scrolling has to be declared to it. The guard can do that itself
 * (`own: 'patch'` wraps `scrollTo` and the like), but then its own call that puts the page
 * back goes through the wrapper too and declares a second of the page's own scrolling, in
 * which the tile's next move stands (measured with @dasl/tile-loader 5.1.0). So the wrapping
 * is done here, and leaves out what is called while a scroll event is being handled: that is
 * the guard putting the page back.
 */
type Guard = { expect(ms?: number): void };

const guards = new Set<Guard>();
let unwrap: (() => void) | undefined;

function wrap(win: Window & typeof globalThis) {
	let handling = false;
	const restore: (() => void)[] = [];
	const patch = (target: object | undefined, name: string) => {
		const owner = target as Record<string, unknown> | undefined;
		const original = owner?.[name];
		if (!owner || typeof original !== 'function') return;
		const wrapped = function (this: unknown, ...args: unknown[]) {
			// A focus that says it will not scroll explains no scroll.
			const quiet = name === 'focus' && (args[0] as FocusOptions | undefined)?.preventScroll;
			if (!handling && !quiet) for (const guard of guards) guard.expect();
			return original.apply(this, args);
		};
		owner[name] = wrapped;
		// Someone else's wrapper around this one is left in place.
		restore.push(() => {
			if (owner[name] === wrapped) owner[name] = original;
		});
	};
	for (const name of ['scrollTo', 'scrollBy', 'scroll']) {
		patch(win, name);
		patch(win.Element.prototype, name);
	}
	patch(win.Element.prototype, 'scrollIntoView');
	patch(win.HTMLElement.prototype, 'focus');

	// The page's scroll events go from the window down to the document and back up: the
	// guards hear them in between.
	const before = (event: Event) => {
		if (event.target !== win.document) return;
		handling = true;
		setTimeout(after);
	};
	const after = () => (handling = false);
	win.addEventListener('scroll', before, true);
	win.addEventListener('scroll', after);
	return () => {
		win.removeEventListener('scroll', before, true);
		win.removeEventListener('scroll', after);
		restore.forEach((undo) => undo());
	};
}

/** Declares the page's own scrolling to `guard` until the returned function is called. */
export function declareOwnScrolling(guard: Guard): () => void {
	guards.add(guard);
	unwrap ??= wrap(window);
	return () => {
		guards.delete(guard);
		if (guards.size) return;
		unwrap?.();
		unwrap = undefined;
	};
}
