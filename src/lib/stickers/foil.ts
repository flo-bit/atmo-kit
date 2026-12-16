import { gloss, type Finish } from './finishes.js';

type Context = CanvasRenderingContext2D;
const metals = {
	Gold: ['#77430e', '#e7b550', '#fff4bd'],
	Silver: ['#474353', '#b6bece', '#f9fcff'],
	'Rose Gold': ['#853c3a', '#eaa191', '#fff1db']
};

function random(seed: number) {
	return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// A very fine, stationary tooth under the moving reflections. Never sample art.
function grain() {
	const c = document.createElement('canvas');
	c.width = c.height = 512;
	const ctx = c.getContext('2d')!;
	const image = ctx.createImageData(c.width, c.height),
		rand = random(79);
	for (let i = 0; i < image.data.length; i += 4) {
		image.data[i] = image.data[i + 1] = image.data[i + 2] = rand() < 0.5 ? 255 : 0;
		image.data[i + 3] = 18 * rand();
	}
	ctx.putImageData(image, 0, 0);
	return c;
}
let tooth: HTMLCanvasElement | undefined;

// Broad curved reflections move independently, like light tents over stamped foil.
// The print contributes luminance, not hue. Preserve the darkest ink and the
// lightest detail instead of flattening them with an opaque specular stripe.
export function metal(name: keyof typeof metals, art: (c: Context) => void): Finish {
	const [shadow, mid, light] = metals[name];
	return (ctx, x, y) => {
		const { width: w, height: h } = ctx.canvas;
		ctx.save();
		ctx.fillStyle = mid;
		ctx.fillRect(0, 0, w, h);
		function reflection(
			u: number,
			v: number,
			rx: number,
			ry: number,
			angle: number,
			color: string
		) {
			ctx.save();
			ctx.scale(w, h);
			ctx.translate(u, v);
			ctx.rotate(angle);
			ctx.scale(rx, ry);
			const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
			glow.addColorStop(0, color);
			glow.addColorStop(0.35, color + 'bb');
			glow.addColorStop(1, color + '00');
			ctx.fillStyle = glow;
			ctx.fillRect(-1, -1, 2, 2);
			ctx.restore();
		}
		reflection(0.24 + x * 0.21, 0.68 + y * 0.3, 0.67, 0.4, -0.6 + y * 0.22, shadow);
		reflection(0.82 - x * 0.18, 0.23 - y * 0.27, 0.42, 0.58, 0.47 + x * 0.3, shadow);
		reflection(0.32 + x * 0.44, 0.24 + y * 0.37, 0.6, 0.25, -0.74 + x * 0.28, light);
		reflection(0.75 - x * 0.38, 0.78 - y * 0.34, 0.53, 0.32, -0.45 - y * 0.25, light);
		ctx.globalCompositeOperation = 'luminosity';
		ctx.globalAlpha = 0.7;
		art(ctx);
		ctx.globalCompositeOperation = 'soft-light';
		ctx.globalAlpha = 0.58;
		ctx.fillStyle = mid;
		ctx.fillRect(0, 0, w, h);
		ctx.globalCompositeOperation = 'overlay';
		ctx.globalAlpha = 0.46;
		reflection(0.33 + x * 0.38, 0.28 + y * 0.36, 0.55, 0.19, -0.75 + x * 0.28, light);
		reflection(0.38 - x * 0.22, 0.6 - y * 0.19, 0.45, 0.29, -0.65, shadow);
		ctx.globalCompositeOperation = 'screen';
		ctx.globalAlpha = 0.44;
		reflection(0.29 + x * 0.41, 0.31 + y * 0.38, 0.39, 0.105, -0.75 + x * 0.28, light);
		reflection(0.73 - x * 0.41, 0.79 - y * 0.38, 0.35, 0.15, -0.45 - y * 0.25, light);
		ctx.globalCompositeOperation = 'source-over';
		ctx.globalAlpha = 1;
		ctx.drawImage((tooth ??= grain()), 0, 0, w, h);
		ctx.restore();
	};
}

/** The artwork's box in canvas pixels, and how many of those make one CSS pixel. */
export type Area = { x: number; y: number; w: number; h: number; ratio: number };

// Canvas pixels per texture unit; a 128px sticker spans 512 units. Flakes and
// facets grow with the 0.7th power of the displayed size, so a large sticker
// carries more, relatively finer pieces while a thumbnail keeps a readable few.
// Measure the contained art in CSS pixels, never the canvas or the device, and
// use its geometric mean so wide and tall stickers are neither stretched nor coarse.
export function pitch({ w, h, ratio }: Area) {
	const side = Math.sqrt(w * h);
	if (!side || !(ratio > 0)) return 1;
	return (side / 512) * Math.min(1.2, Math.max(0.55, (side / ratio / 128) ** -0.3));
}

export function hash(i: number, j: number, k: number) {
	let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k + 1, 1274126177);
	n = Math.imul(n ^ (n >>> 13), 1103515245);
	return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Interlocking shards share vertices, with alternating diagonal splits. Hash
// each lattice point so the sheet is endless and a resize only uncovers more.
export function shards(columns: number, rows: number) {
	const vertex = (i: number, j: number) => [
		i + (hash(i, j, 0) - 0.5) * 0.88,
		j + (hash(i, j, 1) - 0.5) * 0.88
	];
	const list: { group: number; points: number[][] }[] = [];
	for (let j = -rows; j < rows; j++)
		for (let i = -columns; i < columns; i++) {
			const [top, bottom] = hash(i, j, 2) < 0.5 ? [j, j + 1] : [j + 1, j];
			const a = vertex(i, top),
				b = vertex(i, bottom),
				c = vertex(i + 1, top),
				d = vertex(i + 1, bottom);
			list.push({ group: Math.floor(hash(i, j, 3) * 32), points: [a, b, c] });
			list.push({ group: Math.floor(hash(i, j, 4) * 32), points: [b, d, c] });
		}
	return list;
}

// Sheets and scatters are shared by every sticker of a similar size.
export function remember<T>(cache: Map<string, T>, key: string, make: () => T) {
	let value = cache.get(key);
	if (!value) {
		if (cache.size > 11) cache.delete(cache.keys().next().value!);
		cache.set(key, (value = make()));
	}
	return value;
}

// A small set of normals batches hundreds of facets without locking their
// colors together. The light stays as broad as the canvas, whatever the facets.
const sheets = new Map<string, Path2D[]>();
export function prismatic(area: Area): Finish {
	const cell = (pitch(area) * 512) / 27;
	const columns = Math.ceil(area.w / 2 / cell) + 1,
		rows = Math.ceil(area.h / 2 / cell) + 1;
	const cx = area.x + area.w / 2,
		cy = area.y + area.h / 2;
	const groups = remember(sheets, `${columns}:${rows}`, () => {
		const paths = Array.from({ length: 32 }, () => new Path2D());
		for (const { group, points } of shards(columns, rows)) {
			const p = paths[group];
			p.moveTo(points[0][0], points[0][1]);
			p.lineTo(points[1][0], points[1][1]);
			p.lineTo(points[2][0], points[2][1]);
			p.closePath();
		}
		return paths;
	});
	return (ctx, x, y) => {
		const { width: w, height: h } = ctx.canvas;
		const reach = ((8 / 19) * Math.sqrt(w * h)) / cell;
		ctx.save();
		ctx.translate(cx, cy);
		ctx.scale(cell, cell);
		ctx.lineWidth = 0.018;
		groups.forEach((p, i) => {
			const angle = i * 2.4,
				dx = Math.cos(angle),
				dy = Math.sin(angle);
			const t = angle + 3.5 * (dx * x + dy * y);
			const u = (w * (0.5 + 0.36 * Math.sin(t)) - cx) / cell,
				v = (h * (0.5 + 0.31 * Math.cos(t * 1.3)) - cy) / cell;
			const g = ctx.createLinearGradient(
				u - dx * reach,
				v - dy * reach,
				u + dx * reach,
				v + dy * reach
			);
			const hue = 204 + 64 * Math.sin(t * 0.71);
			g.addColorStop(0, `hsla(${hue},90%,38%,0.24)`);
			g.addColorStop(0.36, `hsla(${hue + 45},100%,62%,0.68)`);
			g.addColorStop(0.48, '#d7ffffcc');
			g.addColorStop(0.52, '#fffffffa');
			g.addColorStop(0.64, `hsla(${hue + 150},100%,70%,0.73)`);
			g.addColorStop(1, `hsla(${hue + 110},93%,50%,0.22)`);
			const flash = Math.cos(t) ** 8;
			ctx.globalAlpha = 0.2 + 0.24 * flash;
			ctx.fillStyle = g;
			ctx.fill(p);
			ctx.strokeStyle = '#ffffff55';
			ctx.stroke(p);
			if (flash > 0.04) {
				ctx.globalAlpha = flash * 0.09;
				ctx.fillStyle = '#fff';
				ctx.fill(p);
			}
		});
		ctx.restore();
	};
}

// Scatter in continuous space, not cells. A broad distribution of sizes and
// independent normals lets most pieces go clear while a few flash brightly.
// One seeded 2048-unit sheet, centred on the art, repeats beyond its edges.
type Piece = {
	x: number;
	y: number;
	r: number;
	angle: number;
	phase: number;
	dx: number;
	dy: number;
	hue: number;
};
const sheet = 2048;
const fields: Piece[][] = [];
function field(stars: boolean) {
	if (fields[+stars]) return fields[+stars];
	const rand = random(stars ? 812 : 941);
	return (fields[+stars] = Array.from({ length: stars ? 3440 : 7520 }, () => ({
		x: (rand() - 0.5) * sheet,
		y: (rand() - 0.5) * sheet,
		r: stars ? 3 + 15 * rand() ** 2 : 2 + 8.5 * rand() ** 2,
		angle: stars ? (rand() - 0.5) * 0.95 : rand() * Math.PI,
		phase: rand() * Math.PI,
		dx: rand() * 6 - 3,
		dy: rand() * 6 - 3,
		hue: rand() * 360
	})));
}

// Every piece that can touch a box reaching `u` and `v` units from the centre.
export function scattered(stars: boolean, u: number, v: number) {
	const list: Piece[] = [];
	for (const p of field(stars)) {
		const far = u + p.r,
			deep = v + p.r;
		for (let y = p.y + sheet * Math.ceil((-deep - p.y) / sheet); y <= deep; y += sheet)
			for (let x = p.x + sheet * Math.ceil((-far - p.x) / sheet); x <= far; x += sheet)
				list.push({ ...p, x, y });
	}
	return list;
}

const scatters = new Map<string, (Piece & { path: Path2D })[]>();
function scatter(stars: boolean, area: Area, share = 1, coat = !stars): Finish {
	const unit = pitch(area);
	// Round the reach up so neighbouring sizes share one set of paths.
	const u = 32 * Math.ceil(area.w / unit / 64),
		v = 32 * Math.ceil(area.h / unit / 64);
	const cx = area.x + area.w / 2,
		cy = area.y + area.h / 2;
	const all = remember(scatters, `${stars}:${u}:${v}`, () =>
		scattered(stars, u, v).map((p) => {
			const r = p.r,
				shape = new Path2D();
			if (stars) {
				shape.moveTo(0, -r);
				shape.quadraticCurveTo(r * 0.09, -r * 0.12, r * 0.8, 0);
				shape.quadraticCurveTo(r * 0.09, r * 0.12, 0, r);
				shape.quadraticCurveTo(-r * 0.09, r * 0.12, -r * 0.8, 0);
				shape.quadraticCurveTo(-r * 0.09, -r * 0.12, 0, -r);
			} else
				for (let j = 0; j < 6; j++) {
					const a = (j * Math.PI) / 3;
					shape.lineTo(r * Math.cos(a), r * Math.sin(a));
				}
			shape.closePath();
			const path = new Path2D();
			path.addPath(shape, new DOMMatrix().translate(p.x, p.y).rotate((p.angle * 180) / Math.PI));
			return { ...p, path };
		})
	);
	// The sheet is in random order, so its first pieces are an even, sparser scatter.
	const pieces = share < 1 ? all.slice(0, Math.round(all.length * Math.max(0, share))) : all;
	return (ctx, x, y) => {
		ctx.save();
		ctx.translate(cx, cy);
		ctx.scale(unit, unit);
		for (const p of pieces) {
			const t = p.dx * x + p.dy * y;
			const shine = Math.cos(p.phase + t) ** 2;
			if (shine < 0.035) continue;
			const h = p.hue + 95 * t;
			const color = ctx.createLinearGradient(p.x - p.r, p.y, p.x + p.r, p.y + p.r * 0.38);
			color.addColorStop(0, `hsl(${h},92%,53%)`);
			color.addColorStop(0.43, `hsl(${h + 48},100%,78%)`);
			color.addColorStop(0.59, 'white');
			color.addColorStop(1, `hsl(${h + 145},98%,57%)`);
			ctx.globalAlpha = (stars ? 0.98 : 0.87) * shine;
			ctx.fillStyle = color;
			ctx.fill(p.path);
			if (shine > 0.66) {
				ctx.strokeStyle = stars ? '#ffffffca' : '#ffffff81';
				ctx.lineWidth = stars ? 1.1 : 0.7;
				ctx.stroke(p.path);
			}
		}
		ctx.restore();
		if (coat) gloss(ctx, x, y);
	};
}

/** Hexagonal flakes alone: a share of the sheet, without the laminate Confetti adds. */
export const flakes = (area: Area, share: number) => scatter(false, area, share, false);

export const confetti = (area: Area) => scatter(false, area);
export const sparkle = (area: Area) => scatter(true, area);
