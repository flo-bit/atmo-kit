import { lightSticker } from './laminate.js';
import { paperFold } from './fold.js';

export type StickerPeelOptions = {
	/**
	 * Where a peeled sticker can be dropped. While the pointer is over it, the element has
	 * `data-sticker-over`. Without one the sticker always returns to its place.
	 */
	target?: () => Element | null | undefined;
	/**
	 * The sticker was released over the target. The app decides what that means. `point` is
	 * where the sticker's centre was, in viewport pixels.
	 */
	ondrop?: (point: { x: number; y: number }) => void;
	/**
	 * The target is a surface the sticker is stuck on, not a tray it disappears into. The lifted
	 * sticker grows or shrinks to `size()` CSS pixels, the side of its square where it would
	 * land, and a drop ends at once so the app can show it in place.
	 */
	place?: { size?: () => number };
	/**
	 * Touch: `'hold'` lifts after a long press and leaves scrolling alone. `'up'` also lifts
	 * on a drag that goes upward at all, even diagonally; give the element `touch-action: none`
	 * and scroll sideways yourself if you need to.
	 */
	touch?: 'hold' | 'up';
	disabled?: boolean;
};

function ramp(t: number) {
	const x = Math.min(1, Math.max(0, t));
	return x * x * (3 - 2 * x);
}

// Keep one edge pinned until the curl lifts, then follow the hand. Once
// detached, returning across the origin must not start a second peel.
function lift(
	image: HTMLImageElement | HTMLCanvasElement,
	anchor: HTMLElement,
	target: Element | null | undefined,
	start: PointerEvent,
	initial: PointerEvent,
	place?: StickerPeelOptions['place']
) {
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	// Under a finger a sticker that is being placed comes straight up and follows: a curl
	// first would hold it back, and a moving transform is all a phone has to draw.
	const simple = reduced || (!!place && start.pointerType === 'touch');
	const rect = image.getBoundingClientRect(),
		size = Math.max(rect.width, rect.height),
		left = rect.left + (rect.width - size) / 2,
		top = rect.top + (rect.height - size) / 2;
	const dest = target?.getBoundingClientRect();
	const x = dest ? dest.left + dest.width / 2 : start.clientX,
		y = dest ? dest.top + dest.height / 2 : start.clientY;
	const landing = place?.size?.() ?? 0;
	const grow = landing > 0 && size > 0 ? landing / size : 1;
	const { paper, render, turn, reach } = paperFold(image);
	let endX = 0,
		endY = 0;
	paper.setAttribute('data-sticker-peel', '');
	paper.style.cssText = `position:fixed;pointer-events:none;user-select:none;z-index:500;width:${size}px;height:${size}px;left:${left}px;top:${top}px`;
	document.body.appendChild(paper);
	const opacity = anchor.style.opacity;
	anchor.dataset.peeling = '';
	anchor.style.opacity = '0';
	let flippedAt = 0,
		progress = 0,
		frame = 0,
		over = false,
		dx = 0,
		dy = 0;
	function paint() {
		frame = 0;
		const now = performance.now();
		if (!flippedAt) {
			const angle = dx || dy ? Math.atan2(dy, dx) : -Math.PI / 2;
			const span = size * reach(angle);
			const distance = Math.min(
				Math.max(1.15 * size, span),
				(dest && Math.hypot(x - start.clientX, y - start.clientY) * 0.94) || size,
				Math.min(innerWidth, innerHeight) * 0.48
			);
			progress = simple
				? 1
				: Math.min(1, 0.08 + (0.92 * Math.hypot(dx, dy)) / Math.max(size * 0.65, distance));
			render(progress, angle);
			endX = span * Math.cos(angle);
			endY = span * Math.sin(angle);
			if (progress === 1) flippedAt = now;
		}
		if (flippedAt) {
			const t = simple ? 1 : Math.min(1, (now - flippedAt) / 290);
			turn(t);
			const follow = ramp(t);
			const spin = reduced ? 0 : Math.max(-10, Math.min(10, dx / 10)) * follow;
			paper.style.transform = `translate(${endX + (dx - endX) * follow}px,${endY + (dy - endY) * follow}px) rotate(${spin}deg) scale(${place ? 1 + (grow - 1) * follow : over ? 1 - 0.4 * follow : 1})`;
			if (t < 1) frame = requestAnimationFrame(paint);
		}
		const shadow = `drop-shadow(0 ${3 + progress * 10}px ${3 + progress * 7}px #18181b40)`;
		if (paper.style.filter !== shadow) paper.style.filter = shadow;
		target?.toggleAttribute('data-sticker-over', over);
	}
	function move(e: PointerEvent) {
		dx = e.clientX - start.clientX;
		dy = e.clientY - start.clientY;
		over =
			!!dest &&
			Math.hypot(dx, dy) > 26 &&
			e.clientX > dest.left - 12 &&
			e.clientX < dest.right + 12 &&
			e.clientY > dest.top - 12 &&
			e.clientY < dest.bottom + 12;
		if (!frame) frame = requestAnimationFrame(paint);
	}
	move(initial);
	cancelAnimationFrame(frame);
	paint();
	function release(drop: boolean) {
		cancelAnimationFrame(frame);
		target?.removeAttribute('data-sticker-over');
		const accepted = over && drop;
		const restore = () => {
			paper.remove();
			lightSticker(image, 0, 0);
			delete anchor.dataset.peeling;
			anchor.style.opacity = opacity;
		};
		if (reduced || !anchor.isConnected || (accepted && place)) restore();
		else if (!flippedAt && !accepted) {
			const at = performance.now();
			function settle() {
				const t = Math.min(1, (performance.now() - at) / 220);
				render(progress * (1 - ramp(t)));
				if (t < 1) requestAnimationFrame(settle);
				else restore();
			}
			settle();
		} else {
			if (flippedAt) turn(1);
			const end = accepted
				? `translate(${x - left - size / 2}px,${y - top - size / 2}px) scale(.08)`
				: 'none';
			const flight = paper.animate(
				[{ transform: paper.style.transform }, { transform: end, opacity: accepted ? 0 : 1 }],
				{
					duration: accepted ? 175 : 245,
					easing: accepted ? 'ease-in' : 'cubic-bezier(.21,1.18,.47,1)'
				}
			);
			flight.onfinish = flight.oncancel = restore;
		}
		return accepted;
	}
	const point = () => ({ x: left + size / 2 + dx, y: top + size / 2 + dy });
	return { move, release, point };
}

// A touch callout can arrive after pointercancel, or target the page behind
// the lifted sticker. Guard just this touch until the next press or timeout.
function guardCallout(node: HTMLElement, start: PointerEvent, signal: AbortSignal) {
	const guard = new AbortController();
	const options = { capture: true, signal: guard.signal };
	window.addEventListener(
		'contextmenu',
		(event) => {
			if (event instanceof PointerEvent && event.pointerType && event.pointerType !== 'touch')
				return;
			if (
				event.composedPath().includes(node) ||
				Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) < 32
			)
				event.preventDefault();
		},
		options
	);
	window.addEventListener('pointerdown', () => guard.abort(), options);
	signal.addEventListener(
		'abort',
		() => {
			setTimeout(() => guard.abort(), 600);
		},
		{ once: true }
	);
}

/**
 * Lets the viewer peel the sticker inside `node` off the page with a drag (mouse or pen) or a
 * long press (touch). The peel is a temporary copy: the original stays in place, hidden and
 * marked `data-peeling`, and returns when released. Escape, scrolling or losing focus cancel.
 * A click that ends a peel is suppressed. With reduced motion there is no curl or flight.
 */
export function peelSticker(node: HTMLElement, initial: StickerPeelOptions = {}) {
	let options = initial;
	let cancel: (() => void) | undefined,
		suppressUntil = 0;
	function start(e: PointerEvent) {
		if (!e.isPrimary) {
			cancel?.();
			return;
		}
		if (options.disabled || e.button || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
		const image = node.querySelector<HTMLImageElement | HTMLCanvasElement>(
			'img, canvas:not([data-sticker-layer])'
		);
		if (
			!image ||
			(image instanceof HTMLImageElement && !image.naturalWidth) ||
			!image.width ||
			node.hasAttribute('data-peeling')
		)
			return;
		cancel?.();
		suppressUntil = 0;
		const touch = e.pointerType === 'touch',
			controller = new AbortController(),
			signal = controller.signal;
		const target = options.target?.();
		let drag: ReturnType<typeof lift> | undefined, hold: ReturnType<typeof setTimeout> | undefined;
		function finish(drop = false) {
			controller.abort();
			cancel = undefined;
			clearTimeout(hold);
			if (!drag) return;
			suppressUntil = performance.now() + 450;
			if (drag.release(drop)) options.ondrop?.(drag.point());
		}
		cancel = () => finish();
		if (touch)
			hold = setTimeout(() => {
				drag = lift(image, node, target, e, e, options.place);
			}, 300);
		window.addEventListener(
			'pointermove',
			(event) => {
				if (event.pointerId !== e.pointerId) return;
				if (drag) {
					drag.move(event);
					return;
				}
				const dx = event.clientX - e.clientX,
					dy = event.clientY - e.clientY;
				if (Math.hypot(dx, dy) < 8) return;
				// Unless the host owns upward drags, leave scrolling alone.
				if (touch && !(options.touch === 'up' && -dy > 0.4 * Math.abs(dx))) {
					finish();
					return;
				}
				clearTimeout(hold);
				drag = lift(image, node, target, e, event, options.place);
			},
			{ signal, capture: true }
		);
		window.addEventListener(
			'pointerup',
			(event) => {
				if (event.pointerId === e.pointerId) {
					drag?.move(event);
					finish(true);
				}
			},
			{ signal }
		);
		window.addEventListener('pointercancel', cancel, { signal });
		window.addEventListener('blur', cancel, { signal });
		window.addEventListener('scroll', cancel, { signal });
		window.addEventListener(
			'keydown',
			(event) => {
				if (event.key === 'Escape') finish();
			},
			{ signal }
		);
		if (touch) {
			node.addEventListener(
				'touchmove',
				(event) => {
					if (drag && event.cancelable) event.preventDefault();
				},
				{ passive: false, signal }
			);
			guardCallout(node, e, signal);
		}
	}
	function click(e: MouseEvent) {
		if (e.detail && performance.now() < suppressUntil) {
			e.preventDefault();
			e.stopImmediatePropagation();
		}
	}
	node.addEventListener('pointerdown', start);
	node.addEventListener('click', click, true);
	return {
		update(next: StickerPeelOptions = {}) {
			options = next;
			if (next.disabled) cancel?.();
		},
		destroy() {
			cancel?.();
			node.removeEventListener('pointerdown', start);
			node.removeEventListener('click', click, true);
		}
	};
}
