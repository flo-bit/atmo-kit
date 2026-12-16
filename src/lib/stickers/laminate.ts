import type { StickerMaterial } from './data.js';
import { stickerMaterialOf } from './data.js';
import { createStickerSurface, type StickerLight, type StickerRegion } from './surface.js';

export type StickerLaminateOptions = {
	material?: StickerMaterial;
	/** Ordered spot materials. Replace the array to change them; it is compared by identity. */
	regions?: readonly StickerRegion[];
	/**
	 * `false`: only the light follows the pointer over the sticker. `true`: the sticker also
	 * turns in 3D, and touch input counts. `'page'`: as `true`, following the mouse anywhere.
	 */
	tilt?: boolean | 'page';
	/** With tilt, turn once slowly after a few idle seconds. */
	sway?: boolean;
	/**
	 * The image is animated. A canvas would freeze its first frame, so it plays uncoated.
	 * With reduced motion it is coated, which also holds it still.
	 */
	animated?: boolean;
	/**
	 * A fixed light position, both axes from -1 to 1, instead of one that follows the pointer.
	 * Give several stickers the same one and they share a light. A new position eases over.
	 */
	light?: { x: number; y: number };
	/**
	 * Paints the frames itself, from artwork of its own, in place of `material` and `regions`.
	 * It is called again whenever the canvas changes size. Return `undefined` while there is
	 * nothing to paint, and pass a new function to repaint.
	 */
	surface?: (target: HTMLCanvasElement, ratio: number) => StickerLight | undefined;
	/** Called when the coated canvas takes over from the image, and when it gives it back. */
	onpaint?: (painted: boolean) => void;
};

const layers = new WeakMap<Element, StickerLight>();
const drivers = new WeakMap<Element, (x?: number, y?: number) => boolean>();

// Building a surface is the expensive part. Many stickers arriving at once take turns over a
// few frames instead of blocking one long one, so scrolling and dragging stay responsive.
let budgetFrame = 0,
	budgetSpent = 0;
/** Repaints an attached sticker for a light position, for effects that move it themselves. */
export function lightSticker(source: Element, x: number, y: number) {
	layers.get(source)?.(x, y);
}

/**
 * Takes over the light of an attached sticker for a motion of your own, such as a page that
 * turns: it is repainted for `x`, `y` into the canvas it already has, and its own easing
 * waits. Call without a position to give the light back; it eases on from where you left it.
 * Returns `false` when there is nothing to repaint: no coating yet, plain Matte, or reduced
 * motion.
 */
export function driveSticker(source: Element, x?: number, y?: number) {
	return drivers.get(source)?.(x, y) ?? false;
}

/**
 * Coats an image (or canvas) that is in the document. A canvas with `data-sticker-layer` is
 * inserted right after it and shows the complete coated frame; while it is painted the
 * original is masked out but keeps its layout, focus and hit testing. Stack the two, for
 * example in one grid cell at the same size. Browser only.
 */
export function laminateSticker(
	source: HTMLImageElement | HTMLCanvasElement,
	initial: StickerLaminateOptions = {}
) {
	const parent = source.parentElement!;
	const reduced = matchMedia('(prefers-reduced-motion: reduce)');
	const resize = new ResizeObserver(refresh);
	let options: StickerLaminateOptions = {},
		kind: StickerMaterial = 'Matte',
		layer: HTMLCanvasElement | undefined,
		events: HTMLElement | undefined,
		paint: StickerLight | undefined,
		ratio = 0,
		frame = 0,
		rock = 0,
		driven = false;
	let x = 0,
		y = 0,
		gx = 0,
		gy = 0;
	let idleTimer: number | undefined,
		idleStart = 0,
		pressed = false;
	const spots = () => !!options.regions?.length || !!options.surface;
	function pauseIdle() {
		if (idleTimer !== undefined) window.clearTimeout(idleTimer);
		idleStart = 0;
	}
	function rest() {
		pauseIdle();
		if (!options.tilt || !options.sway || reduced.matches || document.hidden || pressed) return;
		idleTimer = window.setTimeout(() => {
			if (parent.hasAttribute('data-peeling') || parent.closest('[inert]')) {
				rest();
				return;
			}
			idleStart = performance.now();
			refresh();
		}, 3200);
	}
	function press() {
		pressed = true;
		pauseIdle();
	}
	function release(e: PointerEvent) {
		pressed = false;
		if (e.pointerType === 'touch' || !options.tilt) reset();
		else rest();
	}
	function motionChange() {
		pressed = false;
		rock = x = y = 0;
		reset();
	}
	function show(painted: boolean) {
		if (!layer) return;
		if (layer.hasAttribute('data-painted') !== painted) options.onpaint?.(painted);
		layer.toggleAttribute('data-painted', painted);
		layer.style.visibility = painted ? '' : 'hidden';
		// Only one complete frame may contribute alpha.
		const mask = painted ? 'linear-gradient(transparent, transparent)' : '';
		source.style.setProperty('-webkit-mask-image', mask);
		source.style.setProperty('mask-image', mask);
	}
	function draw(now: number) {
		frame = 0;
		if (!layer) return;
		// drawImage(img) only exposes the default animation frame.
		if (source instanceof HTMLImageElement && options.animated && !reduced.matches) {
			show(false);
			paint = undefined;
			source.style.transform = '';
			return;
		}
		const w = source.clientWidth,
			h = source.clientHeight;
		if (!w || !h) return;
		// A still sticker is sharp enough at two pixels per point, at half the paint of three.
		const scale = options.tilt
			? Math.min(devicePixelRatio, 768 / Math.max(w, h))
			: Math.min(devicePixelRatio, 2, 384 / Math.max(w, h));
		if (layer.width !== Math.round(w * scale) || layer.height !== Math.round(h * scale)) {
			layer.width = Math.round(w * scale);
			layer.height = Math.round(h * scale);
			paint = undefined;
		}
		// A capped canvas keeps its pixels while the sticker keeps growing.
		if (ratio !== scale) paint = undefined;
		ratio = scale;
		const dirty = !paint;
		let began = 0;
		if (!paint) {
			if (now !== budgetFrame) {
				budgetFrame = now;
				budgetSpent = 0;
			}
			if (budgetSpent > 7) {
				refresh();
				return;
			}
			began = performance.now();
			paint = options.surface
				? options.surface(layer, scale)
				: createStickerSurface(layer, source, kind, {
						regions: options.regions,
						ratio: scale
					});
			if (!paint) {
				show(false);
				return;
			}
		}
		// Someone else moves the light for now. Only a new surface is painted here.
		if (driven) {
			if (dirty) {
				paint(x, y);
				show(true);
			}
			return;
		}
		// One slow, shallow arc, then sleep again. Ease toward the same targets
		// for idle and pointer input so taking over never snaps the sticker.
		const phase = idleStart ? Math.max(0, (now - idleStart) / 3600) : 0;
		if (phase >= 1 || (idleStart && parent.closest('[inert]'))) rest();
		const amount = idleStart ? Math.sin(phase * Math.PI) ** 2 : 0;
		const tx = gx + amount * (0.21 * Math.cos(phase * 2 * Math.PI) - 0.07 * gx);
		const ty = gy + amount * (0.17 * Math.sin(phase * 2 * Math.PI) - 0.07 * gy);
		x += (tx - x) * 0.22;
		y += (ty - y) * 0.22;
		if (Math.abs(x - tx) < 0.001) x = tx;
		if (Math.abs(y - ty) < 0.001) y = ty;
		const t = rock ? Math.min(1, Math.max(0, (now - rock) / 850)) : 1;
		const wave = t < 1 ? Math.sin(t * 2 * Math.PI) * Math.sin(t * Math.PI) * 1.15 : 0;
		const lx = x + wave,
			ly = y + wave * 0.42;
		if (dirty || kind !== 'Matte' || spots()) {
			if (reduced.matches) paint(lx * 0.5, ly * 0.5);
			else paint(lx, ly);
			if (dirty) show(true);
		}
		if (began) budgetSpent += performance.now() - began;
		if (options.tilt) {
			const turn =
				!reduced.matches && (lx || ly)
					? `perspective(780px) rotateX(${-ly * 7}deg) rotateY(${lx * 9}deg)`
					: '';
			source.style.transform = layer.style.transform = turn;
		}
		if (idleStart || t < 1 || x !== gx || y !== gy) refresh();
	}
	function refresh() {
		if (!frame) frame = requestAnimationFrame(draw);
	}
	function invalidate() {
		paint = undefined;
		refresh();
	}
	function home() {
		const light = options.light;
		gx = light ? Math.max(-1, Math.min(1, Number(light.x) || 0)) : 0;
		gy = light ? Math.max(-1, Math.min(1, Number(light.y) || 0)) : 0;
	}
	function tilt(e: PointerEvent) {
		if (options.light) return;
		if (reduced.matches || parent.hasAttribute('data-peeling')) return;
		if (e.pointerType === 'touch' && !options.tilt) return;
		const page = options.tilt === 'page' && e.pointerType === 'mouse';
		if (!page && (!(e.target instanceof Node) || !parent.contains(e.target))) return;
		const r = page
			? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }
			: source.getBoundingClientRect();
		if (!r.width || !r.height) return;
		gx = Math.max(-1, Math.min(1, (2 * (e.clientX - r.left)) / r.width - 1));
		gy = Math.max(-1, Math.min(1, (2 * (e.clientY - r.top)) / r.height - 1));
		rock = 0;
		rest();
		refresh();
	}
	function reset() {
		rest();
		home();
		refresh();
	}
	function unlisten() {
		if (!events) return;
		events.removeEventListener('pointermove', tilt, true);
		events.removeEventListener('pointerleave', reset);
		events.removeEventListener('pointerdown', press, true);
		events.removeEventListener('pointerup', release, true);
		events.removeEventListener('pointercancel', release, true);
		events = undefined;
	}
	function clear() {
		cancelAnimationFrame(frame);
		frame = 0;
		paint = undefined;
		show(false);
		layer?.remove();
		layer = undefined;
		resize.disconnect();
		layers.delete(source);
		drivers.delete(source);
		driven = false;
		source.style.transform = '';
		source.removeEventListener('load', invalidate);
		source.removeEventListener('error', invalidate);
		pauseIdle();
		pressed = false;
		unlisten();
		document.removeEventListener('visibilitychange', motionChange);
		reduced.removeEventListener('change', motionChange);
	}
	function update(next: StickerLaminateOptions) {
		const previous = options;
		options = next;
		const material = stickerMaterialOf(next.material);
		const changed = kind !== material;
		kind = material;
		// A plain still image needs no canvas at all.
		if (kind === 'Matte' && !next.tilt && !next.animated && !spots()) {
			clear();
			return;
		}
		if (!layer) {
			layer = document.createElement('canvas');
			layer.setAttribute('data-sticker-layer', '');
			layer.ariaHidden = 'true';
			layer.style.pointerEvents = 'none';
			layer.style.visibility = 'hidden';
			parent.insertBefore(layer, source.nextSibling);
			source.addEventListener('load', invalidate);
			source.addEventListener('error', invalidate);
			resize.observe(source);
			document.addEventListener('visibilitychange', motionChange);
			reduced.addEventListener('change', motionChange);
			layers.set(source, (lx, ly) => {
				if ((kind !== 'Matte' || spots()) && !reduced.matches) paint?.(lx, ly);
			});
			drivers.set(source, (lx, ly) => {
				if (lx === undefined || ly === undefined) {
					if (driven) {
						driven = false;
						refresh();
					}
					return false;
				}
				if (!paint || reduced.matches || (kind === 'Matte' && !spots())) return false;
				driven = true;
				paint((x = lx), (y = ly));
				return true;
			});
		}
		const root = next.tilt === 'page' ? document.documentElement : parent;
		if (events !== root) {
			unlisten();
			events = root;
			events.addEventListener('pointermove', tilt, true);
			events.addEventListener('pointerleave', reset);
			events.addEventListener('pointerdown', press, true);
			events.addEventListener('pointerup', release, true);
			events.addEventListener('pointercancel', release, true);
		}
		if (!next.tilt) source.style.transform = layer.style.transform = '';
		const same = !changed && previous.regions === next.regions && previous.surface === next.surface;
		if (same && previous.tilt === next.tilt && previous.animated === next.animated) {
			if (next.light || previous.light) {
				const px = gx,
					py = gy;
				home();
				if (px !== gx || py !== gy) refresh();
			}
			rest();
			return;
		}
		// Catch the light once when the material changes under the viewer.
		rock = next.tilt && !reduced.matches && changed && paint ? performance.now() : 0;
		home();
		x = gx;
		y = gy;
		rest();
		invalidate();
	}
	/** Rocks the light across the sticker once, for a response without a pointer. */
	function catchLight() {
		if (!layer || !options.tilt || reduced.matches) return;
		rock = performance.now();
		refresh();
	}
	update(initial);
	return { update, destroy: clear, catchLight };
}
