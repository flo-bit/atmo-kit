// Editors with `deferUpdates` write their text when the page is left or hidden, and on a key
// pressed with Ctrl, Cmd or Alt (a save or submit shortcut). The listeners are added once,
// when this module loads: at `window`, `beforeunload`, `pagehide`, `popstate` and a key sent
// to `window` run in the order they were added, so this way they run before the handlers of
// any component that uses the editor. `visibilitychange` and keys sent to elements are heard at
// `window` in the capture phase, before every handler further in.

const flushers = new Set<() => void>();

function flushAll(): void {
	for (const flush of flushers) flush();
}

if (typeof window !== 'undefined') {
	const capture = { capture: true };
	for (const type of ['beforeunload', 'pagehide', 'popstate'])
		window.addEventListener(type, flushAll, capture);
	window.addEventListener(
		'keydown',
		(event) => {
			if (event.metaKey || event.ctrlKey || event.altKey) flushAll();
		},
		capture
	);
	window.addEventListener(
		'visibilitychange',
		() => {
			if (document.visibilityState === 'hidden') flushAll();
		},
		capture
	);
}

/** Write this editor's text whenever the page is left or hidden, or a shortcut is pressed. */
export function flushOnLeave(flush: () => void): () => void {
	flushers.add(flush);
	return () => void flushers.delete(flush);
}
