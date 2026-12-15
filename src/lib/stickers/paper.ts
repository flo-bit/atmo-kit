// One shared tile of paper tooth: fine specks and a few short fibres. Drawn on a canvas
// rather than a data URL so a strict img-src policy does not matter.
/**
 * The colour of a page, as `--paper`. Dark paper is matte: `--paper-glare` scales every
 * highlight on it, so its depth comes from shadow and grain.
 */
export const paperTone =
	'[--paper:color-mix(in_srgb,var(--base-50)_55%,white)] dark:[--paper:color-mix(in_srgb,var(--base-800)_82%,var(--base-700))] dark:[--paper-glare:0.28]';

let tile: HTMLCanvasElement | undefined;
function tooth() {
	const n = 192;
	const c = document.createElement('canvas');
	c.width = c.height = n;
	const ctx = c.getContext('2d')!;
	let seed = 4177;
	const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	const image = ctx.createImageData(n, n);
	for (let i = 0; i < image.data.length; i += 4) {
		image.data[i] = image.data[i + 1] = image.data[i + 2] = rand() < 0.5 ? 255 : 0;
		image.data[i + 3] = 13 * rand() ** 1.6;
	}
	ctx.putImageData(image, 0, 0);
	for (let i = 0; i < 46; i++) {
		const x = rand() * n,
			y = rand() * n,
			a = rand() * Math.PI,
			len = 4 + rand() ** 2 * 16;
		ctx.strokeStyle = i % 2 ? '#fff' : '#000';
		ctx.globalAlpha = 0.02 + rand() * 0.035;
		ctx.lineWidth = 0.6;
		// Draw across the edges too so the tile repeats without seams.
		for (const dx of [-n, 0, n])
			for (const dy of [-n, 0, n]) {
				ctx.beginPath();
				ctx.moveTo(x + dx, y + dy);
				ctx.quadraticCurveTo(
					x + dx + len * 0.5 * Math.cos(a + 0.4),
					y + dy + len * 0.5 * Math.sin(a + 0.4),
					x + dx + len * Math.cos(a),
					y + dy + len * Math.sin(a)
				);
				ctx.stroke();
			}
	}
	return c;
}

/** Fills a canvas with paper grain at the size it is shown, and again when that changes. */
export function paperGrain(node: HTMLCanvasElement) {
	function draw() {
		const w = node.clientWidth,
			h = node.clientHeight;
		if (!w || !h) return;
		const ratio = Math.min(2, devicePixelRatio || 1);
		const cw = Math.round(w * ratio),
			ch = Math.round(h * ratio);
		if (node.width === cw && node.height === ch) return;
		node.width = cw;
		node.height = ch;
		const ctx = node.getContext('2d');
		const pattern = ctx?.createPattern((tile ??= tooth()), 'repeat');
		if (!ctx || !pattern) return;
		ctx.fillStyle = pattern;
		ctx.fillRect(0, 0, cw, ch);
	}
	const resize = new ResizeObserver(draw);
	resize.observe(node);
	return {
		destroy() {
			resize.disconnect();
		}
	};
}
