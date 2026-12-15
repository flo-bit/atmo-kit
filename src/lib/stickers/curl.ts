import { paperFold } from './fold.js';

export type StickerCurlOptions = {
	disabled?: boolean;
	/** How far the corner is lifted, 0 to 1. Default 0.3. */
	amount?: number;
	/** The direction the corner is pulled in, in radians. Default up and to the left. */
	angle?: number;
	/** Anything that changes when the sticker's look does, so the curl is drawn again. */
	key?: unknown;
	/**
	 * Change this number to press the sticker down once: it is rolled onto the paper from its
	 * far edge to the lifted corner, and ends at `amount`, or flat when disabled.
	 */
	settle?: number;
};

/**
 * Draws the sticker inside `node` with one corner lifted. The image keeps its layout, alt text
 * and hit testing; it and its coating are hidden while the curl shows. The corner eases up and
 * down when `amount` or `disabled` change, and follows size changes. Pass a new `key` after
 * changing the material. With reduced motion nothing eases. Browser only.
 */
export function curlSticker(node: HTMLElement, initial: StickerCurlOptions = {}) {
	let options = initial,
		fold: ReturnType<typeof paperFold> | undefined,
		paper: HTMLElement | undefined,
		// How far the corner is lifted right now.
		shown = 0,
		frame = 0,
		easing = 0,
		waited = 0,
		pressed = 0;
	const hidden = new Set<HTMLElement>();
	const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	const goal = () => (options.disabled ? 0 : Math.min(0.9, Math.max(0.02, options.amount ?? 0.3)));
	const find = () =>
		node.querySelector<HTMLImageElement | HTMLCanvasElement>(
			':scope > img, :scope > canvas:not([data-sticker-layer])'
		);
	function clear() {
		paper?.remove();
		paper = fold = undefined;
		for (const element of hidden) element.style.opacity = '';
		hidden.clear();
	}
	function build() {
		if (fold) return true;
		const image = find();
		if (!image) return false;
		const ready = image instanceof HTMLImageElement ? image.complete && image.naturalWidth : true;
		const w = image.clientWidth,
			h = image.clientHeight;
		// Wait for the load event or a size.
		if (!ready || !w || !h) return false;
		const coating = image.nextElementSibling;
		const layer =
			coating instanceof HTMLCanvasElement && coating.matches('[data-sticker-layer]')
				? coating
				: undefined;
		// The coating paints a frame after the image loads. Animated art never gets one.
		if (layer && !layer.hasAttribute('data-painted') && waited++ < 20) {
			schedule();
			return false;
		}
		waited = 0;
		// A copy of the sticker as it is lit now. Lifting and pressing the corner only folds it.
		fold = paperFold(image, false);
		paper = fold.paper;
		paper.setAttribute('data-sticker-curl', '');
		paper.ariaHidden = 'true';
		// A square around the sticker's box, sized in percent so it grows and shrinks with it.
		const size = Math.max(w, h);
		paper.style.cssText = `position:relative;place-self:center;pointer-events:none;width:${(size / w) * 100}%;height:auto;aspect-ratio:1;min-width:0;min-height:0`;
		node.append(paper);
		for (const element of [image, layer]) {
			if (!element) continue;
			element.style.opacity = '0';
			hidden.add(element);
		}
		return true;
	}
	function paint() {
		if (shown < 0.004) return clear();
		if (build()) fold!.render(shown, options.angle ?? (-3 * Math.PI) / 4);
	}
	function ease(to: number, from: number, duration: number) {
		cancelAnimationFrame(easing);
		easing = 0;
		if (still() || !node.isConnected || from === to) {
			shown = to;
			return paint();
		}
		const start = performance.now();
		const step = (now: number) => {
			const t = Math.min(1, Math.max(0, (now - start) / duration));
			shown = from + (to - from) * (1 - (1 - t) ** 3);
			paint();
			easing = t < 1 ? requestAnimationFrame(step) : 0;
		};
		step(start);
	}
	// Draw again from the sticker as it is now: a new size, picture or coating.
	function refresh() {
		frame = 0;
		clear();
		if (press()) return;
		if (!easing) shown = goal();
		paint();
	}
	// Roll the sticker down once for a new `settle`.
	function press() {
		if (!options.settle || options.settle === pressed) return false;
		pressed = options.settle;
		ease(goal(), Math.max(0.5, goal()), 360);
		return true;
	}
	function schedule() {
		if (!frame) frame = requestAnimationFrame(() => (frame = requestAnimationFrame(refresh)));
	}
	const resize = new ResizeObserver(schedule);
	resize.observe(node);
	// A coating that arrives or leaves later. Our own paper is not a reason to draw again.
	const changes = new MutationObserver((records) => {
		if (
			records.some((record) =>
				[...record.addedNodes, ...record.removedNodes].some(
					(changed) => !(changed instanceof Element && changed.hasAttribute('data-sticker-curl'))
				)
			)
		)
			schedule();
	});
	changes.observe(node, { childList: true });
	node.addEventListener('load', schedule, true);
	// Picked up again before it has settled: stop where it should end.
	const grab = () => {
		if (!easing) return;
		cancelAnimationFrame(easing);
		easing = 0;
		shown = goal();
		paint();
	};
	node.addEventListener('pointerdown', grab);
	shown = goal();
	schedule();
	return {
		update(next: StickerCurlOptions = {}) {
			const previous = options,
				before = goal();
			options = next;
			if (press()) return;
			if (goal() !== before) ease(goal(), shown, 190);
			else if (
				previous.angle !== next.angle ||
				JSON.stringify(previous.key ?? null) !== JSON.stringify(next.key ?? null)
			)
				schedule();
		},
		destroy() {
			cancelAnimationFrame(frame);
			cancelAnimationFrame(easing);
			resize.disconnect();
			changes.disconnect();
			node.removeEventListener('load', schedule, true);
			node.removeEventListener('pointerdown', grab);
			clear();
		}
	};
}
