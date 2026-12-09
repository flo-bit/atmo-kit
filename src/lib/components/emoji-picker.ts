// Helpers of EmojiPicker.svelte, kept out of its module script.

/** Once loaded, later pickers open without a loading state. */
export const loaded = { done: false };

// Added to the picker's shadow root. The colours come from custom properties set on the
// EmojiPicker's element, so light and dark follow Kit's `dark:` variant.
const css = `
.picker { border: 0; border-radius: 0; }
.nav, .indicator-wrapper { display: none !important; }
.pad-top { height: 0.625rem; }
.search-row { padding-inline: 0.625rem; padding-bottom: 0.375rem; gap: 0.25rem; }
input.search {
	min-height: 2.5rem; padding: 0.5rem 0.75rem; font-size: 0.875rem; line-height: 1.25rem;
	border: 1px solid var(--kit-input-border); border-radius: var(--atmo-radius-control, 0.625rem);
	background: var(--kit-recess); color: var(--input-font-color); box-shadow: var(--kit-input-shadow);
	transition: border-color var(--atmo-duration, 120ms);
}
input.search:hover { border-color: var(--kit-input-border-hover); }
input.search:focus-visible { border-color: var(--outline-color); outline: 2px solid var(--outline-color); outline-offset: -1px; }
:focus-visible { outline: 2px solid var(--outline-color); outline-offset: -2px; }
.emoji, button.emoji { border-radius: var(--atmo-radius-control, 0.625rem); transition: background-color var(--atmo-duration, 120ms); }
.skintone-button-wrapper { background: transparent; }
.skintone-list {
	inset-inline-end: 0.375rem; top: 0; padding: 0.25rem;
	background: var(--background); border: 1px solid var(--border-color);
	border-radius: var(--atmo-radius-control, 0.625rem); box-shadow: var(--kit-shadow);
}
.tabpanel { scrollbar-width: thin; scrollbar-color: var(--kit-scrollbar) transparent; padding-inline: 0.25rem; }
.category { padding: 0.625rem 0.5rem 0.25rem; font-size: 0.75rem; font-weight: 500; }
.favorites { border-top: 1px solid var(--border-color); padding: 0.125rem 0.25rem; scrollbar-width: none; }
.message { padding: 1rem; font-size: 0.875rem; color: var(--category-font-color); }
@media (prefers-reduced-motion: reduce) { input.search, .emoji, button.emoji { transition: none; } }
`;
let sheet: CSSStyleSheet | undefined;

export function style(root: ShadowRoot) {
	// A constructed sheet is not subject to a page's `style-src`; fall back to a <style> otherwise.
	if ('adoptedStyleSheets' in root && typeof CSSStyleSheet.prototype.replaceSync === 'function') {
		if (!sheet) {
			sheet = new CSSStyleSheet();
			sheet.replaceSync(css);
		}
		if (!root.adoptedStyleSheets.includes(sheet))
			root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
	} else if (!root.querySelector('style[data-kit]')) {
		const element = document.createElement('style');
		element.dataset.kit = '';
		element.textContent = css;
		root.append(element);
	}
}

// Arrow keys between emoji: left and right in reading order, up and down to the nearest emoji
// in the row above or below, across category headings.
export function neighbour(from: HTMLElement, key: string): HTMLElement | undefined {
	const container = from.closest('.tabpanel, .favorites');
	if (!container) return;
	const items = [...container.querySelectorAll<HTMLElement>('button.emoji')];
	const index = items.indexOf(from);
	if (key === 'ArrowLeft') return items[index - 1];
	if (key === 'ArrowRight') return items[index + 1];
	if (key === 'Home') return items[0];
	if (key === 'End') return items.at(-1);
	const start = from.getBoundingClientRect();
	const x = start.left + start.width / 2;
	const candidates = key === 'ArrowDown' ? items.slice(index + 1) : items.slice(0, index).reverse();
	let row: number | undefined;
	let best: HTMLElement | undefined;
	let distance = Infinity;
	for (const item of candidates) {
		const box = item.getBoundingClientRect();
		if (Math.abs(box.top - start.top) < 2) continue;
		if (row === undefined) row = box.top;
		else if (Math.abs(box.top - row) >= 2) break;
		const d = Math.abs(box.left + box.width / 2 - x);
		if (d < distance) [best, distance] = [item, d];
	}
	return best;
}

// Keeps one emoji per list (the grid, the favourites) in the Tab order: the last one focused
// there, or the first. Lists re-render on category changes and searches; this follows them.
export function rove(root: ShadowRoot): () => void {
	const lists = [...root.querySelectorAll<HTMLElement>('.tabpanel, .favorites')];
	const current = new Map<HTMLElement, HTMLElement>();
	const update = (list: HTMLElement) => {
		const items = list.querySelectorAll<HTMLElement>('button.emoji');
		const chosen = current.get(list);
		const stop = chosen && list.contains(chosen) ? chosen : items[0];
		for (const item of items) item.tabIndex = item === stop ? 0 : -1;
	};
	// The grid's scroll container is a Tab stop of its own in the picker; the emoji are enough.
	root.querySelector<HTMLElement>('.tabpanel')?.setAttribute('tabindex', '-1');
	const focusin = (event: Event) => {
		const item = event.target;
		if (!(item instanceof HTMLElement) || !item.matches('button.emoji')) return;
		const list = lists.find((list) => list.contains(item));
		if (!list) return;
		current.set(list, item);
		update(list);
	};
	const observer = new MutationObserver((records) => {
		for (const list of lists) if (records.some(({ target }) => list.contains(target))) update(list);
	});
	for (const list of lists) {
		update(list);
		observer.observe(list, { childList: true, subtree: true });
	}
	root.addEventListener('focusin', focusin);
	return () => {
		observer.disconnect();
		root.removeEventListener('focusin', focusin);
	};
}
