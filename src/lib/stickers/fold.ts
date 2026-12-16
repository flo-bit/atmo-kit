import { lightSticker } from './laminate.js';
import { stickerArtworkSize } from './surface.js';

// Keep the flap in its own coordinate system: once the fold passes the
// midpoint most of the underside lies outside the original image bounds.
export function paperFold(
	image: HTMLImageElement | HTMLCanvasElement,
	/**
	 * Repaint the sticker's material as the fold moves, as a peel in the hand does. Without it
	 * the sticker is copied once as it looks now and only folded, which costs almost nothing.
	 */
	relight = true
) {
	const n = relight ? 512 : 384,
		half = n / 2;
	let angle = -Math.PI / 2;
	function layer() {
		const el = document.createElement('canvas');
		el.width = el.height = n;
		el.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
		return el.getContext('2d')!;
	}
	const front = layer(),
		back = layer(),
		art = layer();
	// The square paper circumscribes the element's box; the artwork is contained in that box.
	const [sw, sh] = stickerArtworkSize(image);
	const bw = image.clientWidth || sw,
		bh = image.clientHeight || sh;
	const box = n / Math.max(bw, bh);
	const fit = Math.min((bw * box) / sw, (bh * box) / sh),
		w = sw * fit,
		h = sh * fit;
	const coating = image.nextElementSibling;
	const coated =
		coating instanceof HTMLCanvasElement && coating.matches('[data-sticker-layer][data-painted]');
	function light(x: number, y: number) {
		art.clearRect(0, 0, n, n);
		if (coated) {
			if (relight) lightSticker(image, x, y);
			art.drawImage(coating, (n - bw * box) / 2, (n - bh * box) / 2, bw * box, bh * box);
		} else art.drawImage(image, (n - w) / 2, (n - h) / 2, w, h);
	}
	light(0, 0);
	const paper = document.createElement('div');
	paper.appendChild(front.canvas);
	paper.appendChild(back.canvas);
	back.canvas.style.filter = 'drop-shadow(0 3px 4px #18181b45)';
	function reach(direction: number) {
		return (Math.abs(Math.cos(direction)) * w + Math.abs(Math.sin(direction)) * h) / n;
	}
	function slice(ctx: CanvasRenderingContext2D, x: number, flap: boolean) {
		ctx.clearRect(0, 0, n, n);
		ctx.save();
		ctx.translate(half, half);
		ctx.rotate(angle);
		ctx.beginPath();
		ctx.rect(x, -n, flap ? -2 * n : 2 * n, 2 * n);
		ctx.clip();
		ctx.rotate(-angle);
		ctx.drawImage(art.canvas, -half, -half);
		if (flap) {
			ctx.rotate(angle);
			ctx.globalCompositeOperation = 'source-atop';
			const shade = ctx.createLinearGradient(x, 0, x - 0.23 * n, 0);
			shade.addColorStop(0, '#a4a0ade0');
			shade.addColorStop(0.28, '#fff');
			shade.addColorStop(1, '#eeeaf4db');
			ctx.fillStyle = shade;
			ctx.fillRect(-n, -n, n * 2, n * 2);
		}
		ctx.restore();
	}
	// Both halves share the same line, moving from the near edge to the far edge.
	function render(progress: number, direction = angle) {
		angle = direction;
		const cos = Math.cos(angle),
			sin = Math.sin(angle);
		const x = (progress - 0.5) * reach(angle) * n;
		if (coated && relight) light(progress * cos, progress * sin);
		slice(front, x, false);
		slice(back, x, true);
		back.canvas.style.transform = `translate(${(200 * x * cos) / n}%,${(200 * x * sin) / n}%) rotate(${angle}rad) scaleX(-1) rotate(${-angle}rad)`;
	}
	// At detachment the entire visible sticker is the mirrored underside.
	// Roll it over at its current position instead of resetting the crease.
	function turn(t: number) {
		const face = t >= 0.5;
		const ctx = face ? front : back;
		front.canvas.hidden = !face;
		back.canvas.hidden = face;
		if (face) {
			if (coated) light((1 - t) * Math.cos(angle), (1 - t) * Math.sin(angle));
			front.clearRect(0, 0, n, n);
			front.drawImage(art.canvas, 0, 0);
		}
		ctx.canvas.style.transform =
			t === 1
				? 'none'
				: `rotate(${angle}rad) scaleX(${-Math.cos(t * Math.PI)}) rotate(${-angle}rad)`;
	}
	return { paper, render, turn, reach };
}
