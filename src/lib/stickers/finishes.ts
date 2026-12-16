// All textures are synthetic. The source may be a cross-origin thumbnail;
// only use it as an image or a compositing mask, never read its pixels.
type Context = CanvasRenderingContext2D;
export type Finish = (c: Context, x: number, y: number) => void;

export function random(seed: number) {
	return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// A shared diffraction film. Store the local phase and slope of the foil,
// not an RGBA rainbow: as the light turns, different ridges catch it and
// the troughs go completely clear. Only the small light map changes per frame.
function foil() {
	const n = 256;
	const film = document.createElement('canvas');
	film.width = film.height = n;
	const c = film.getContext('2d')!;
	const image = c.createImageData(n, n);
	const pixels = new Uint32Array(image.data.buffer);
	const phase = new Float32Array(pixels.length),
		slope = new Float32Array(pixels.length),
		intensity = new Float32Array(pixels.length);
	const rand = random(233);
	const ramp = c.createLinearGradient(0, 0, n, 0);
	for (const [i, color] of [
		'#9060ff00',
		'#724bff00',
		'#8c52ff58',
		'#009aff90',
		'#3effe5a0',
		'#fffdddc7',
		'#ffe44692',
		'#ff4e7885',
		'#ff40ec48',
		'#985aff00',
		'#985aff00',
		'#985aff00'
	].entries())
		ramp.addColorStop(i / 11, color);
	c.fillStyle = ramp;
	c.fillRect(0, 0, n, 1);
	const palette = new Uint32Array(c.getImageData(0, 0, n, 1).data.buffer);
	for (let i = 0; i < pixels.length; i++) {
		const u = (i % n) / n,
			v = Math.floor(i / n) / n;
		const bend = Math.sin(7 * u - 5 * v) + 0.44 * Math.cos(11 * v + 3 * u);
		phase[i] =
			n *
			(1.91 * u +
				1.34 * v +
				0.21 * bend +
				0.027 * Math.sin(21 * u + 13 * v) +
				0.032 * (rand() - 0.5));
		slope[i] = n * (0.32 * bend + 0.26 * Math.sin(6 * v + u));
		intensity[i] =
			0.54 +
			0.33 * Math.sin(10 * v - 9 * u + bend) +
			0.21 * Math.cos(21 * v + 3 * u) +
			0.17 * rand();
	}
	return (ctx: Context, x: number, y: number) => {
		const shift = n * (0.72 * x + 0.47 * y);
		for (let i = 0; i < pixels.length; i++) {
			pixels[i] = palette[(phase[i] + shift + slope[i] * (y - 0.48 * x)) & 255];
			image.data[i * 4 + 3] *= intensity[i];
		}
		c.putImageData(image, 0, 0);
		ctx.drawImage(film, 0, 0, ctx.canvas.width, ctx.canvas.height);
	};
}
let film: Finish | undefined;
export const holo: Finish = (ctx, x, y) => (film ??= foil())(ctx, x, y);

function texture() {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 600;
	return canvas.getContext('2d')!;
}

function flecks(): Finish {
	const base = texture();
	const { width: w, height: h } = base.canvas;
	const rand = random(77);
	const unit = w / 400;
	const colors = ['#fff', '#a6eaff', '#fff', '#ffe8a6', '#fff', '#efbeff'];
	const points: { x: number; y: number; r: number; phase: number; dx: number; dy: number }[] = [];
	for (let i = 0; i < 14000; i++) {
		const x = rand() * w,
			y = rand() * h,
			r = unit * (0.48 + rand() ** 2 * 1.26);
		base.fillStyle = i % 4 === 0 ? '#343240' : i % 5 === 0 ? colors[i % colors.length] : '#fff';
		base.globalAlpha = 0.18 + 0.46 * rand();
		base.fillRect(x, y, r, r * 0.83);
		if (i % 7 === 0)
			points.push({
				x,
				y,
				r: r + unit * 0.8,
				phase: rand() * Math.PI,
				dx: rand() * 6 - 3,
				dy: rand() * 6 - 3
			});
	}
	return (ctx, lx, ly) => {
		ctx.save();
		ctx.scale(ctx.canvas.width / w, ctx.canvas.height / h);
		ctx.drawImage(base.canvas, 0, 0);
		points.forEach(({ x, y, r, phase, dx, dy }, i) => {
			const shine = Math.cos(phase + dx * lx + dy * ly) ** 36;
			if (shine < 0.08) return;
			ctx.globalAlpha = shine;
			ctx.fillStyle = colors[i % colors.length];
			ctx.fillRect(x - r / 2, y - r / 2, r, r);
			if (i % 13 !== 0) return;
			const arm = r * 3.65 * shine;
			ctx.fillStyle = '#fff';
			ctx.beginPath();
			ctx.moveTo(x, y - arm);
			ctx.quadraticCurveTo(x, y, x + arm, y);
			ctx.quadraticCurveTo(x, y, x, y + arm);
			ctx.quadraticCurveTo(x, y, x - arm, y);
			ctx.quadraticCurveTo(x, y, x, y - arm);
			ctx.fill();
		});
		ctx.restore();
	};
}
let silver: Finish | undefined;
export const glitter: Finish = (ctx, x, y) => (silver ??= flecks())(ctx, x, y);

export const gloss: Finish = (ctx, x, y) => {
	const { width: w, height: h } = ctx.canvas;
	ctx.save();
	ctx.scale(w, h);
	const u = 0.14 + 0.35 * x,
		v = -0.52 + 0.24 * y;
	const window = ctx.createRadialGradient(u, v, 0.42, u, v, 1.08);
	window.addColorStop(0, '#ffffff00');
	window.addColorStop(0.5, '#ffffff18');
	window.addColorStop(0.76, '#ffffff72');
	window.addColorStop(0.78, '#ffffff15');
	window.addColorStop(1, '#ffffff00');
	ctx.fillStyle = window;
	ctx.fillRect(0, 0, 1, 1);
	const stripe = ctx.createLinearGradient(u - 0.18, 0, u + 0.65, 0.4 + y * 0.2);
	for (const [stop, alpha] of [
		[0, 0],
		[0.48, 0],
		[0.56, 0.22],
		[0.57, 0.04],
		[0.6, 0.04],
		[0.61, 0.19],
		[0.8, 0]
	])
		stripe.addColorStop(stop, `rgba(255,255,255,${alpha})`);
	ctx.fillStyle = stripe;
	ctx.fillRect(0, 0, 1, 1);
	ctx.restore();
};

export const pearl: Finish = (ctx, x, y) => {
	ctx.save();
	ctx.scale(ctx.canvas.width, ctx.canvas.height);
	const u = 0.2 + 0.34 * x,
		v = 0.13 + 0.28 * y;
	const shell = ctx.createRadialGradient(u, v, 0, u, v, 1.12);
	for (const [i, color] of [
		'#ffffffe0',
		'#fff3bd41',
		'#ff8adc47',
		'#9bfaff52',
		'#7b6dcf32',
		'#fff5d375',
		'#ffaed746',
		'#94ffef4d'
	].entries())
		shell.addColorStop(i / 7, color);
	ctx.fillStyle = shell;
	ctx.fillRect(0, 0, 1, 1);
	ctx.restore();
};

function paper(fibers: boolean) {
	const c = texture(),
		rand = random(91),
		w = c.canvas.width;
	if (fibers) {
		c.fillStyle = '#ffedcd45';
		c.fillRect(0, 0, w, w);
	}
	for (let i = 0; i < 42000; i++) {
		c.fillStyle = i % 2 ? '#ffffff' : '#442437';
		c.globalAlpha = fibers ? 0.12 : 0.085;
		c.fillRect(rand() * w, rand() * w, 1.6, 1.6);
	}
	if (fibers)
		for (let i = 0; i < 5200; i++) {
			const x = rand() * w,
				y = rand() * w,
				a = rand() * Math.PI,
				len = 5 + rand() ** 3 * 40;
			c.strokeStyle = i % 3 ? '#fffdf3' : '#69492e';
			c.globalAlpha = 0.06 + rand() * 0.19;
			c.lineWidth = 0.5 + rand() ** 3 * 1.7;
			c.beginPath();
			c.moveTo(x, y);
			c.quadraticCurveTo(
				x + len * Math.cos(a + 0.32) * 0.45,
				y + len * Math.sin(a + 0.32) * 0.45,
				x + len * Math.cos(a),
				y + len * Math.sin(a)
			);
			c.stroke();
		}
	return c.canvas;
}
let tooth: HTMLCanvasElement | undefined, fibers: HTMLCanvasElement | undefined;
export const matte: Finish = (ctx) =>
	ctx.drawImage((tooth ??= paper(false)), 0, 0, ctx.canvas.width, ctx.canvas.height);
export const washi: Finish = (ctx, x, y) => {
	ctx.drawImage((fibers ??= paper(true)), 0, 0, ctx.canvas.width, ctx.canvas.height);
	const light = ctx.createLinearGradient(0, 0, ctx.canvas.width, ctx.canvas.height);
	light.addColorStop(0, `rgba(255,250,231,${0.1 + 0.07 * x})`);
	light.addColorStop(1, `rgba(102,55,15,${0.06 + 0.04 * y})`);
	ctx.fillStyle = light;
	ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
};
