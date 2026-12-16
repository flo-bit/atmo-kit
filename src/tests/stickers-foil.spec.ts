import { expect, test } from 'vitest';
import { pitch, scattered, shards } from '../lib/stickers/foil.js';

const square = (css: number, ratio = 1) => ({ x: 0, y: 0, w: css * ratio, h: css * ratio, ratio });
// Size of one flake as a fraction of the sticker.
const relative = (css: number, ratio = 1) => (pitch(square(css, ratio)) * 512) / (css * ratio);

test('flakes and facets get relatively finer, but physically larger, as a sticker grows', () => {
	expect(relative(128)).toBe(1);
	for (const css of [480, 560, 680]) {
		expect(relative(css), `${css}`).toBeGreaterThan(0.6);
		expect(relative(css), `${css}`).toBeLessThan(0.7);
	}
	let last = 0;
	for (const css of [24, 39, 64, 128, 256, 512, 850, 2000]) {
		const size = pitch(square(css));
		expect(size, `${css}`).toBeGreaterThan(last);
		expect(relative(css)).toBeGreaterThanOrEqual(0.55);
		expect(relative(css)).toBeLessThanOrEqual(1.2);
		last = size;
	}
	// Thumbnails keep a few readable pieces instead of dust.
	expect(relative(39)).toBe(1.2);
	expect(relative(96)).toBeGreaterThan(1);
	expect(relative(96)).toBeLessThan(1.1);
});

test('sizing follows displayed pixels, not the device, the canvas or its resolution', () => {
	for (const ratio of [0.5, 1, 2, 3])
		expect(Math.abs(relative(300, ratio) - relative(300))).toBeLessThan(1e-12);
	// The same art letterboxed in a larger canvas, and offset inside it.
	const art = { w: 600, h: 300, ratio: 2 };
	expect(pitch({ x: 0, y: 150, ...art })).toBe(pitch({ x: 40, y: 0, ...art }));
	// Wide and tall stickers of one area match, with one isotropic scale.
	expect(pitch({ x: 0, y: 0, w: 300, h: 600, ratio: 2 })).toBe(pitch({ x: 0, y: 0, ...art }));
	expect(pitch({ x: 0, y: 0, w: 0, h: 0, ratio: 1 })).toBe(1);
	expect(pitch({ x: 0, y: 0, w: 10, h: 10, ratio: 0 })).toBe(1);
});

test('scatter is deterministic, covers the box and keeps its density', () => {
	for (const stars of [true, false]) {
		const small = scattered(stars, 256, 256),
			large = scattered(stars, 512, 512);
		expect(scattered(stars, 256, 256)).toEqual(small);
		const inside = (list: typeof small, u: number, v: number) =>
			list.filter((p) => Math.abs(p.x) <= u && Math.abs(p.y) <= v);
		const density = stars ? 215 : 470;
		expect(Math.abs(inside(small, 256, 256).length / density - 1)).toBeLessThan(0.15);
		expect(Math.abs(inside(large, 512, 512).length / density / 4 - 1)).toBeLessThan(0.1);
		// Growing only uncovers more pieces. Nothing already visible moves.
		const key = (p: (typeof small)[number]) => `${p.x},${p.y},${p.r},${p.phase}`;
		const seen = new Set(large.map(key));
		expect(small.every((p) => seen.has(key(p)))).toBe(true);
		// Every quadrant of a wide box is filled, past one repeat of the sheet.
		const wide = scattered(stars, 1500, 200);
		for (const side of [-1, 1])
			expect(wide.some((p) => side * p.x > 1400 && Math.abs(p.y) < 200)).toBe(true);
		expect(wide.every((p) => Math.abs(p.x) <= 1500 + p.r && Math.abs(p.y) <= 200 + p.r)).toBe(true);
		expect(small.every((p) => p.r >= 2 && p.r <= 18)).toBe(true);
	}
});

test('shards tile the box without gaps and survive a resize', () => {
	const area = (points: number[][]) =>
		Math.abs(
			(points[1][0] - points[0][0]) * (points[2][1] - points[0][1]) -
				(points[2][0] - points[0][0]) * (points[1][1] - points[0][1])
		) / 2;
	const small = shards(4, 3),
		large = shards(6, 6);
	expect(small).toHaveLength(2 * 8 * 6);
	expect(shards(4, 3)).toEqual(small);
	// Two triangles per cell share the split, so interior areas sum to the lattice.
	let total = 0;
	for (const s of shards(12, 12)) total += area(s.points);
	expect(Math.abs(total / (24 * 24) - 1)).toBeLessThan(0.05);
	const seen = new Set(large.map((s) => JSON.stringify(s)));
	expect(small.every((s) => seen.has(JSON.stringify(s)))).toBe(true);
	expect(small.every((s) => s.group >= 0 && s.group < 32 && area(s.points) > 0)).toBe(true);
});
