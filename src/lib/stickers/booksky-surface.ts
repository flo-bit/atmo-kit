import type { BookskyLook } from './booksky.js';
import { gloss, holo, random, type Finish } from './finishes.js';
import { flakes, pitch, remember, shards, type Area } from './foil.js';
import {
	buffer,
	createStickerSurface,
	relief,
	stickerArtworkSize,
	type Bounds,
	type StickerArtwork,
	type StickerLight
} from './surface.js';

type Context = CanvasRenderingContext2D;

// A design's picture and edge together span this much of its image; the rest is room around it.
const STICKER = 968 / 1024;
const PAPER = '#f8f5ef';
const FILM = '#8b8d92';

// Round holographic sequins, loose over the base. Most lie dull; the rest flash a pastel each
// as the light turns. One seeded sheet, centred on the art, repeats beyond its edges.
type Disc = { x: number; y: number; r: number; phase: number; dx: number; dy: number; hue: number };
const SHEET = 1024;
let discs: Disc[] | undefined;
function sheet() {
	if (discs) return discs;
	const rand = random(467);
	return (discs = Array.from({ length: 4000 }, () => ({
		x: (rand() - 0.5) * SHEET,
		y: (rand() - 0.5) * SHEET,
		r: 3.6 + 8 * rand() ** 2,
		phase: rand() * Math.PI,
		dx: rand() * 6 - 3,
		dy: rand() * 6 - 3,
		hue: rand() * 360
	})));
}
const spreads = new Map<string, Disc[]>();
/** Every sequin that can touch a box reaching `u` and `v` units from the centre. */
export function sequinField(u: number, v: number, share = 1) {
	const all = remember(spreads, `${u}:${v}`, () => {
		const list: Disc[] = [];
		for (const p of sheet()) {
			const far = u + p.r,
				deep = v + p.r;
			for (let y = p.y + SHEET * Math.ceil((-deep - p.y) / SHEET); y <= deep; y += SHEET)
				for (let x = p.x + SHEET * Math.ceil((-far - p.x) / SHEET); x <= far; x += SHEET)
					list.push({ ...p, x, y });
		}
		return list;
	});
	return share < 1 ? all.slice(0, Math.round(all.length * Math.max(0, share))) : all;
}
function sequins(area: Area, share: number, w: number, h: number): Finish {
	const unit = pitch(area);
	const u = 32 * Math.ceil(area.w / unit / 64),
		v = 32 * Math.ceil(area.h / unit / 64);
	const cx = area.x + area.w / 2,
		cy = area.y + area.h / 2;
	const pieces = sequinField(u, v, share);
	// Sequins that are turned away are still there: paint them once.
	const dull = buffer(w, h);
	dull.translate(cx, cy);
	dull.scale(unit, unit);
	pieces.forEach((p, i) => {
		dull.fillStyle = i % 3 ? '#5d5a59' : '#9a92b4';
		dull.globalAlpha = 0.22 + 0.05 * ((i * 7) % 5);
		dull.beginPath();
		dull.arc(p.x, p.y, p.r, 0, 2 * Math.PI);
		dull.fill();
	});
	return (ctx, x, y) => {
		ctx.drawImage(dull.canvas, 0, 0);
		ctx.save();
		ctx.translate(cx, cy);
		ctx.scale(unit, unit);
		for (const p of pieces) {
			const t = p.dx * x + p.dy * y;
			const shine = Math.cos(p.phase + t) ** 10;
			if (shine < 0.14) continue;
			ctx.globalAlpha = Math.min(1, 0.25 + shine);
			ctx.fillStyle = `hsl(${p.hue + 110 * t},98%,${62 + 12 * shine}%)`;
			ctx.beginPath();
			ctx.arc(p.x, p.y, p.r, 0, 2 * Math.PI);
			ctx.fill();
			if (shine > 0.7) {
				// A crescent of pure light on the ones that face the viewer.
				ctx.globalAlpha = (shine - 0.7) * 2.6;
				ctx.fillStyle = '#fffef4';
				ctx.beginPath();
				ctx.arc(p.x - p.r * 0.18, p.y - p.r * 0.2, p.r * 0.62, 0, 2 * Math.PI);
				ctx.fill();
			}
		}
		ctx.restore();
	};
}

// Prism glitter: holographic film broken into shards. Most lie dark; as the light turns, a few
// at a time flash a whole rainbow across their face. `dull` is painted once per frame under an
// optional lacquer, `lit` over it.
const facets = new Map<string, Path2D[]>();
function prism(area: Area): { dull: Finish; lit: Finish } {
	const cell = (pitch(area) * 512) / 9;
	const columns = Math.ceil(area.w / 2 / cell) + 1,
		rows = Math.ceil(area.h / 2 / cell) + 1;
	const cx = area.x + area.w / 2,
		cy = area.y + area.h / 2;
	const groups = remember(facets, `${columns}:${rows}`, () => {
		const paths = Array.from({ length: 32 }, () => new Path2D());
		for (const { group, points } of shards(columns, rows)) {
			const path = paths[group];
			path.moveTo(points[0][0], points[0][1]);
			path.lineTo(points[1][0], points[1][1]);
			path.lineTo(points[2][0], points[2][1]);
			path.closePath();
		}
		return paths;
	});
	const place = (ctx: Context) => {
		ctx.translate(cx, cy);
		ctx.scale(cell, cell);
	};
	return {
		dull(ctx, x, y) {
			ctx.save();
			place(ctx);
			ctx.lineWidth = 0.03;
			ctx.strokeStyle = '#1c1e2c66';
			groups.forEach((path, i) => {
				// Each shard is tipped its own way, so each is its own shade of the film.
				const shade = 34 + 22 * Math.sin(i * 2.4 + 1.6 * x - 1.1 * y);
				ctx.fillStyle = `hsl(${228 + 3 * (i % 7)},16%,${shade}%)`;
				ctx.fill(path);
				ctx.stroke(path);
			});
			ctx.restore();
		},
		lit(ctx, x, y) {
			ctx.save();
			place(ctx);
			groups.forEach((path, i) => {
				const angle = i * 2.4,
					dx = Math.cos(angle),
					dy = Math.sin(angle);
				const t = angle + 3.2 * (dx * x + dy * y);
				const flash = Math.cos(t) ** 10;
				if (flash < 0.12) return;
				// One spectrum per shard direction, a couple of shards long.
				const reach = 1.7,
					slide = 2 * Math.sin(t * 1.3);
				const g = ctx.createLinearGradient(
					-dx * reach + slide,
					-dy * reach,
					dx * reach + slide,
					dy * reach
				);
				const hue = 360 * (i / 32) + 140 * (x + y);
				for (let k = 0; k <= 4; k++)
					g.addColorStop(k / 4, `hsl(${hue + 75 * k},96%,${k === 2 ? 78 : 62}%)`);
				ctx.globalAlpha = Math.min(1, flash * 1.25);
				ctx.fillStyle = g;
				ctx.fill(path);
			});
			ctx.restore();
		}
	};
}

// A stationary mottle for stamped foil. Never samples the art.
let mottle: HTMLCanvasElement | undefined;
function hammered() {
	if (mottle) return mottle;
	const c = buffer(256, 256),
		rand = random(613);
	for (let i = 0; i < 420; i++) {
		const x = rand() * 256,
			y = rand() * 256,
			r = 9 + rand() * 24;
		const g = c.createRadialGradient(x, y, 0, x, y, r);
		const tone = i % 2 ? '255,255,255' : '0,0,0';
		g.addColorStop(0, `rgba(${tone},${0.008 + 0.014 * rand()})`);
		g.addColorStop(1, `rgba(${tone},0)`);
		c.fillStyle = g;
		// Wrap, so the tile repeats without a seam.
		for (const ox of [-256, 0, 256])
			for (const oy of [-256, 0, 256]) c.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r);
	}
	return (mottle = c.canvas);
}

// Metal foil in the picture's own colour: the print stays, darkened to bare metal, and broad
// reflections slide over it. Blend modes keep its hue where a fixed palette would replace it.
// They also paint outside the picture, so this needs an opaque canvas that is cut out after.
const foil: Finish = (ctx, x, y) => {
	const { width: w, height: h } = ctx.canvas;
	ctx.save();
	// Bare metal is a little brighter than its print.
	ctx.globalCompositeOperation = 'soft-light';
	ctx.fillStyle = '#ffffff';
	ctx.globalAlpha = 0.28;
	ctx.fillRect(0, 0, w, h);
	ctx.globalCompositeOperation = 'source-over';
	const pattern = ctx.createPattern(hammered(), 'repeat');
	if (pattern) {
		ctx.globalAlpha = 1;
		ctx.fillStyle = pattern;
		ctx.fillRect(0, 0, w, h);
	}
	const reflections: [
		GlobalCompositeOperation,
		number,
		number,
		number,
		number,
		number,
		number,
		string
	][] = [
		['multiply', 0.2, 0.22 + x * 0.22, 0.74 + y * 0.3, 0.7, 0.42, -0.6 + y * 0.2, '#3d3a4c'],
		['multiply', 0.14, 0.86 - x * 0.2, 0.2 - y * 0.26, 0.4, 0.55, 0.47 + x * 0.3, '#4b4658'],
		['overlay', 0.72, 0.34 + x * 0.44, 0.24 + y * 0.37, 0.62, 0.27, -0.74 + x * 0.28, '#ffffff'],
		['overlay', 0.42, 0.74 - x * 0.38, 0.8 - y * 0.34, 0.5, 0.3, -0.45 - y * 0.25, '#ffffff'],
		['soft-light', 0.7, 0.3 + x * 0.41, 0.3 + y * 0.38, 0.4, 0.1, -0.75 + x * 0.28, '#fffbe6']
	];
	for (const [mode, alpha, u, v, rx, ry, angle, color] of reflections) {
		ctx.save();
		ctx.globalCompositeOperation = mode;
		ctx.globalAlpha = alpha;
		ctx.scale(w, h);
		ctx.translate(u, v);
		ctx.rotate(angle);
		ctx.scale(rx, ry);
		const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
		glow.addColorStop(0, color);
		glow.addColorStop(0.4, color + 'aa');
		glow.addColorStop(1, color + '00');
		ctx.fillStyle = glow;
		ctx.fillRect(-1, -1, 2, 2);
		ctx.restore();
	}
	ctx.restore();
};

// Washi: a woven paper. Two sets of threads cross at a slant, with the weave's pits between
// them and a slow unevenness over the whole sheet. The print keeps its colour.
let woven: HTMLCanvasElement | undefined;
function weave() {
	if (woven) return woven;
	const c = buffer(640, 640),
		rand = random(389),
		n = 640,
		step = 7.4;
	for (let i = 0; i < 260; i++) {
		const x = rand() * n,
			y = rand() * n,
			r = 30 + rand() * 90;
		const g = c.createRadialGradient(x, y, 0, x, y, r);
		const tone = i % 2 ? '255,246,230' : '70,24,40';
		g.addColorStop(0, `rgba(${tone},${0.03 + 0.05 * rand()})`);
		g.addColorStop(1, `rgba(${tone},0)`);
		c.fillStyle = g;
		c.fillRect(x - r, y - r, 2 * r, 2 * r);
	}
	c.translate(n / 2, n / 2);
	c.rotate(-0.33);
	for (let v = -n; v < n; v += step) {
		for (let u = -n; u < n; u += step) {
			// The pit where four threads meet, then the lit crown of each thread.
			c.fillStyle = `rgba(74,22,40,${0.34 + 0.46 * rand()})`;
			c.fillRect(u, v, step * 0.46, step * 0.46);
			c.fillStyle = `rgba(255,244,226,${0.22 + 0.55 * rand()})`;
			c.fillRect(u + step * 0.5, v + step * 0.08, step * 0.42, step * 0.3);
			c.fillRect(u + step * 0.08, v + step * 0.52, step * 0.3, step * 0.42);
		}
	}
	return (woven = c.canvas);
}
const washi: Finish = (ctx, x, y) => {
	const { width: w, height: h } = ctx.canvas;
	ctx.drawImage(weave(), 0, 0, w, h);
	// Paper has no gloss: the light only rakes across its tooth.
	const light = ctx.createLinearGradient(w * (0.2 + 0.3 * x), h * (0.1 + 0.3 * y), w, h);
	light.addColorStop(0, `rgba(255,248,232,${0.12 + 0.08 * Math.abs(x)})`);
	light.addColorStop(0.5, 'rgba(255,248,232,0)');
	light.addColorStop(1, `rgba(70,30,20,${0.1 + 0.06 * Math.abs(y)})`);
	ctx.fillStyle = light;
	ctx.fillRect(0, 0, w, h);
};

// The soft, broad shine of a laminate, with one crisp band so a tilt reads as a surface.
const sheen: Finish = (ctx, x, y) => {
	const { width: w, height: h } = ctx.canvas;
	ctx.save();
	ctx.scale(w, h);
	const u = 0.66 + 0.42 * x,
		v = 0.3 + 0.4 * y;
	const haze = ctx.createRadialGradient(u, v, 0, u, v, 0.56);
	haze.addColorStop(0, '#ffffffb0');
	haze.addColorStop(0.5, '#ffffff5c');
	haze.addColorStop(1, '#ffffff00');
	ctx.fillStyle = haze;
	ctx.fillRect(0, 0, 1, 1);
	ctx.restore();
	ctx.save();
	ctx.globalAlpha *= 0.45;
	gloss(ctx, x, y);
	ctx.restore();
};

/**
 * Prepares `target` to show a Booksky design from its clean `image` and returns the function
 * that paints a frame, like `createStickerSurface`. Returns `undefined` while the artwork or
 * the canvas has no size.
 *
 * Pass the design's clean top-level `image`, never its `preview`: the preview is already
 * finished, edged and lit, and coating it again would double all three. A look that is one of
 * the twelve Atmo materials paints exactly as that material.
 *
 * `backing` is optional and only ever used as a silhouette: pass the loaded `preview` and a
 * white edge takes its exact die-cut outline, holes in the picture included. Without it the
 * edge is grown from the picture. No colour of the preview is drawn either way.
 *
 * Without a white edge every frame has exactly the artwork's alpha. With one, the frame is the
 * die-cut outline, opaque wherever the artwork is.
 */
export function createBookskySurface(
	target: HTMLCanvasElement,
	source: StickerArtwork,
	look: BookskyLook,
	{ ratio, backing }: { ratio?: number; backing?: StickerArtwork } = {}
): StickerLight | undefined {
	if (look.material) return createStickerSurface(target, source, look.material, { ratio });
	const w = target.width,
		h = target.height,
		ctx = target.getContext('2d');
	const [sw, sh] = stickerArtworkSize(source);
	if (!ctx || !sw || !sh || !w || !h) return;
	const scale = Math.min(w / sw, h / sh),
		dw = sw * scale,
		dh = sh * scale;
	const bounds: Bounds = [(w - dw) / 2, (h - dh) / 2, dw, dh];
	const area: Area = {
		x: bounds[0],
		y: bounds[1],
		w: dw,
		h: dh,
		ratio: Number(ratio) > 0 ? Number(ratio) : Math.max(w, h) / 512
	};
	const art = (c: Context) => c.drawImage(source, ...bounds);

	// The die-cut outline. The finished preview already has it, with every hole in the picture
	// backed by paper, so take its silhouette when there is one. Otherwise grow the picture by
	// the edge: without pixel access, stamp it around three rings that together fill the margin.
	const edge = look.edge === 'white' ? look.edgeWidth * STICKER * dw : 0;
	const [bw, bh] = backing ? stickerArtworkSize(backing) : [0, 0];
	let outline: HTMLCanvasElement | undefined;
	if (edge >= 0.5) {
		const grown = buffer(w, h);
		// A preview is laid out exactly like its image only when both have one shape.
		if (backing && bw && bh && Math.abs(bw / bh - sw / sh) < 0.01) {
			grown.drawImage(backing, ...bounds);
		} else {
			// Shadows and stray, nearly clear pixels are not part of the cut. Cube the alpha at
			// the picture's own resolution to drop them, then stack it to bring the solid back.
			const fit = Math.min(1, 1024 / Math.max(sw, sh));
			const solid = buffer(Math.round(sw * fit), Math.round(sh * fit));
			const whole = [0, 0, solid.canvas.width, solid.canvas.height] as const;
			solid.drawImage(source, ...whole);
			solid.globalCompositeOperation = 'destination-in';
			solid.drawImage(source, ...whole);
			solid.drawImage(source, ...whole);
			solid.globalCompositeOperation = 'source-over';
			for (let i = 0; i < 3; i++) solid.drawImage(solid.canvas, 0, 0);
			for (const [share, steps] of [
				[1, 72],
				[0.62, 36],
				[0.28, 16]
			])
				for (let i = 0; i < steps; i++) {
					const a = (i / steps) * 2 * Math.PI;
					grown.drawImage(
						solid.canvas,
						bounds[0] + edge * share * Math.cos(a),
						bounds[1] + edge * share * Math.sin(a),
						dw,
						dh
					);
				}
			art(grown);
		}
		grown.globalCompositeOperation = 'source-in';
		grown.fillStyle = look.base === 'holo' ? FILM : PAPER;
		grown.fillRect(0, 0, w, h);
		outline = grown.canvas;
	}
	const shape = (c: Context) => (outline ? c.drawImage(outline, 0, 0) : art(c));
	const shoulder =
		look.gloss > 0 || outline || look.base === 'foil'
			? relief(w, h, shape, bounds, false)
			: undefined;
	const stamped = look.base === 'foil' ? relief(w, h, art, bounds, true) : undefined;

	// Foil and prism glitter belong to the picture, not to the paper edge round it.
	const inked = look.base === 'foil' ? buffer(w, h) : undefined;
	const glitter = look.glitter ? buffer(w, h) : undefined;
	const shards = look.glitter === 'prism' ? prism(area) : undefined;
	const scatter: Finish | undefined =
		look.glitter === 'sequins'
			? sequins(area, look.density, w, h)
			: look.glitter === 'hex'
				? flakes(area, look.density)
				: undefined;

	return (lx, ly) => {
		ctx.clearRect(0, 0, w, h);
		ctx.save();
		if (outline) ctx.drawImage(outline, 0, 0);
		if (inked) {
			// Opaque while it is lit, then cut to the picture exactly once.
			inked.globalCompositeOperation = 'source-over';
			inked.fillStyle = '#8a8580';
			inked.fillRect(0, 0, w, h);
			art(inked);
			foil(inked, lx, ly);
			inked.globalAlpha = 0.5 + 0.15 * Math.sin(3 * lx + 2 * ly);
			inked.drawImage(stamped!, 0, 0);
			inked.globalAlpha = 1;
			inked.globalCompositeOperation = 'destination-in';
			art(inked);
			ctx.drawImage(inked.canvas, 0, 0);
		} else art(ctx);
		// From here on nothing can add to the silhouette.
		ctx.globalCompositeOperation = 'source-atop';
		if (look.base === 'holo') {
			// A grating under the print shows through it more than Atmo's clear Holo coat.
			holo(ctx, lx, ly);
			ctx.globalAlpha = 0.35;
			holo(ctx, lx, ly);
			ctx.globalAlpha = 1;
		}
		if (look.base === 'washi') washi(ctx, lx, ly);
		if (glitter) {
			glitter.globalCompositeOperation = 'source-over';
			glitter.globalAlpha = 1;
			glitter.clearRect(0, 0, w, h);
			if (shards) {
				// Packed shards hide the print; looser ones let the base show between.
				glitter.globalAlpha = look.density;
				shards.dull(glitter, lx, ly);
				if (look.tinted) {
					// A lacquer of the picture's own colour over the film.
					glitter.globalCompositeOperation = 'color';
					glitter.globalAlpha = 0.9;
					art(glitter);
					glitter.globalCompositeOperation = 'source-over';
				}
				glitter.globalAlpha = look.density * (look.tinted ? 0.8 : 1);
				shards.lit(glitter, lx, ly);
				glitter.globalAlpha = 1;
			} else {
				glitter.fillStyle = '#c4c1bd';
				glitter.globalAlpha = 0.6 * look.density;
				glitter.fillRect(0, 0, w, h);
				glitter.globalAlpha = 1;
				scatter!(glitter, lx, ly);
				if (look.tinted) {
					glitter.globalCompositeOperation = 'color';
					glitter.globalAlpha = 0.7;
					art(glitter);
					glitter.globalAlpha = 1;
				}
			}
			// Shards are the picture itself; loose glitter also lies on its edge.
			glitter.globalCompositeOperation = 'destination-in';
			if (shards) art(glitter);
			else shape(glitter);
			ctx.drawImage(glitter.canvas, 0, 0);
		}
		if (look.gloss > 0) {
			// Over a grating the laminate is nearly invisible next to the diffraction.
			ctx.globalAlpha = look.gloss * (look.base === 'holo' ? 0.35 : 1);
			sheen(ctx, lx, ly);
			ctx.globalAlpha = 1;
		}
		if (shoulder) ctx.drawImage(shoulder, 0, 0);
		ctx.restore();
	};
}
