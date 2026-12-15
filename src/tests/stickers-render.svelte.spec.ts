import { afterEach, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { Sticker, StickerMaterialPicker } from '../lib/stickers.js';
import {
	createStickerSurface,
	laminateSticker,
	renderSticker,
	stickerMaterials,
	type StickerRegion
} from '../lib/stickers-render.js';

const N = 64;
function canvas(draw?: (c: CanvasRenderingContext2D) => void, w = N, h = N) {
	const el = document.createElement('canvas');
	el.width = w;
	el.height = h;
	draw?.(el.getContext('2d')!);
	return el;
}
// Fixture: an opaque card with a see-through band and a soft right edge, on a clear canvas.
// x < 8 and y outside 8..56 are fully transparent.
const art = canvas((c) => {
	c.fillStyle = '#d6336c';
	c.fillRect(8, 8, 40, 48);
	c.clearRect(8, 24, 40, 8);
	c.fillStyle = '#1c7ed680';
	c.fillRect(8, 24, 40, 8);
	const edge = c.createLinearGradient(48, 0, 60, 0);
	edge.addColorStop(0, '#d6336c');
	edge.addColorStop(1, '#d6336c00');
	c.fillStyle = edge;
	c.fillRect(48, 8, 12, 48);
});
const rect = (x: number, y: number, w: number, h: number, color = '#000') =>
	canvas((c) => {
		c.fillStyle = color;
		c.fillRect(x, y, w, h);
	});
function pixels(material: Parameters<typeof renderSticker>[2], regions?: StickerRegion[]) {
	const target = canvas();
	expect(renderSticker(target, art, material, { regions })).toBeTypeOf('function');
	return target.getContext('2d')!.getImageData(0, 0, N, N).data;
}
const at = (data: Uint8ClampedArray, x: number, y: number) => [
	...data.subarray((y * N + x) * 4, (y * N + x) * 4 + 4)
];
function near(a: number[], b: number[], tolerance = 3) {
	for (let i = 0; i < 4; i++) expect(Math.abs(a[i] - b[i]), `${a} vs ${b}`).toBeLessThan(tolerance);
}
const alphaOf = (data: Uint8ClampedArray) => data.filter((_, i) => i % 4 === 3);
const source = alphaOf(art.getContext('2d')!.getImageData(0, 0, N, N).data);
function keepsAlpha(data: Uint8ClampedArray, label: string) {
	const alpha = alphaOf(data);
	let worst = 0;
	for (let i = 0; i < alpha.length; i++) worst = Math.max(worst, Math.abs(alpha[i] - source[i]));
	expect(worst, label).toBeLessThanOrEqual(2);
}

afterEach(() => vi.restoreAllMocks());

it('renders an at-rest frame of every finish with exactly the artwork alpha', () => {
	const matte = pixels('Matte');
	for (const material of stickerMaterials) {
		const data = pixels(material);
		keepsAlpha(data, material);
		expect(at(data, 2, 2)).toEqual([0, 0, 0, 0]);
		expect([...data], `${material} is static`).toEqual([...pixels(material)]);
		if (material !== 'Matte') expect([...data]).not.toEqual([...matte]);
	}
	expect([...pixels('Chrome' as never)]).toEqual([...matte]);
});

it('moves the reflection with the light without changing the silhouette', () => {
	const target = canvas();
	const paint = createStickerSurface(target, art, 'Holo')!;
	const read = () => target.getContext('2d')!.getImageData(0, 0, N, N).data;
	expect(at(read(), 20, 40)).toEqual([0, 0, 0, 0]);
	paint(-0.6, 0.2);
	const left = read();
	paint(0.7, -0.4);
	const right = read();
	expect([...left]).not.toEqual([...right]);
	keepsAlpha(left, 'left');
	keepsAlpha(right, 'right');
});

it('fits other aspect ratios and waits for artwork that has no size yet', () => {
	const wide = canvas(undefined, 96, 48);
	renderSticker(wide, art, 'Gold');
	const data = wide.getContext('2d')!.getImageData(0, 0, 96, 48).data;
	const alpha = (x: number, y: number) => data[(y * 96 + x) * 4 + 3];
	expect(alpha(20, 24)).toBe(0);
	expect(alpha(48, 12)).toBe(255);
	expect(alpha(80, 24)).toBe(0);
	expect(renderSticker(canvas(), new Image(), 'Gold')).toBeUndefined();
	expect(renderSticker(canvas(undefined, 0, 0), art, 'Gold')).toBeUndefined();
});

it('sizes flakes and facets by displayed size while keeping the alpha, masks and light', () => {
	const read = (el: HTMLCanvasElement) =>
		el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data;
	for (const material of ['Sparkle', 'Confetti', 'Prismatic'] as const) {
		// The same canvas shown small (many canvas pixels per CSS pixel) or large.
		const shown = (ratio?: number) => {
			const target = canvas();
			renderSticker(target, art, material, { ratio });
			return read(target);
		};
		const small = shown(4),
			large = shown(0.1);
		expect([...small], material).not.toEqual([...large]);
		keepsAlpha(small, `${material} small`);
		keepsAlpha(large, `${material} large`);
		// An off-screen canvas is a 512px sticker, and a bad ratio falls back to that.
		expect([...shown()]).toEqual([...shown(N / 512)]);
		expect([...shown(0)]).toEqual([...shown()]);
		expect([...shown(Number.NaN)]).toEqual([...shown()]);

		// Letterboxed in a wide and a tall canvas: nothing outside the art, in any light.
		for (const [w, h] of [
			[160, 64],
			[64, 160]
		]) {
			const target = canvas(undefined, w, h),
				plain = canvas(undefined, w, h);
			const paint = renderSticker(target, art, material, { ratio: 2 })!;
			renderSticker(plain, art, 'Matte');
			const reference = alphaOf(read(plain));
			for (const [lx, ly] of [
				[-0.08, 0],
				[0.9, -0.7]
			]) {
				paint(lx, ly);
				const alpha = alphaOf(read(target));
				let worst = 0;
				for (let i = 0; i < alpha.length; i++)
					worst = Math.max(worst, Math.abs(alpha[i] - reference[i]));
				expect(worst, `${material} ${w}x${h}`).toBeLessThanOrEqual(2);
			}
		}

		// A spot region uses the same layout as the whole sticker in that material.
		const spot = canvas(),
			whole = canvas();
		renderSticker(spot, art, 'Matte', {
			ratio: 0.5,
			regions: [{ material, mask: rect(0, 0, 28, N) }]
		});
		renderSticker(whole, art, material, { ratio: 0.5 });
		near(at(read(spot), 16, 40), at(read(whole), 16, 40));
		near(at(read(spot), 40, 40), at(pixels('Matte'), 40, 40), 1);
		keepsAlpha(read(spot), `${material} region`);
	}
});

it('takes the unmasked path for missing, empty and ineffective regions', () => {
	const base = [...pixels('Gloss')];
	const buffers = vi.spyOn(document, 'createElement');
	const count = (regions?: StickerRegion[]) => {
		buffers.mockClear();
		const data = [...pixels('Gloss', regions)];
		return [data, buffers.mock.calls.length] as const;
	};
	const [, plain] = count();
	for (const regions of [
		[],
		[{ material: 'Gold', mask: rect(0, 0, N, N), strength: 0 }],
		[{ material: 'Gold', mask: canvas(undefined, 0, 0) }],
		[{ material: 'Gloss', mask: rect(0, 0, N, N) }]
	] satisfies StickerRegion[][]) {
		const [data, created] = count(regions);
		expect(data).toEqual(base);
		expect(created).toBe(plain);
	}
	// A mask with no coverage costs a buffer but changes nothing.
	expect([...pixels('Gloss', [{ material: 'Gold', mask: canvas() }])]).toEqual(base);
});

it('shows the region material inside a partial mask and the base outside it', () => {
	const matte = pixels('Matte'),
		gold = pixels('Gold');
	// Colour is ignored: a white mask covers like a black one.
	const left = pixels('Matte', [{ material: 'Gold', mask: rect(0, 0, 28, N, '#fff') }]);
	near(at(left, 16, 40), at(gold, 16, 40));
	near(at(left, 16, 28), at(gold, 16, 28));
	near(at(left, 40, 40), at(matte, 40, 40), 1);
	near(at(left, 40, 28), at(matte, 40, 28), 1);
	keepsAlpha(left, 'hard mask');

	const half = pixels('Matte', [{ material: 'Gold', mask: rect(0, 0, 28, N), strength: 0.5 }]);
	const mean = at(matte, 16, 40).map((v, i) => (v + at(gold, 16, 40)[i]) / 2);
	near(at(half, 16, 40), mean, 4);
	near(at(half, 40, 40), at(matte, 40, 40), 1);
	keepsAlpha(half, 'half strength');

	// Half-transparent mask pixels are the same coverage as half strength.
	const veil = pixels('Matte', [{ material: 'Gold', mask: rect(0, 0, 28, N, '#00000080') }]);
	near(at(veil, 16, 40), at(half, 16, 40), 4);
});

it('stretches a mask of any resolution over the artwork rectangle', () => {
	const gold = pixels('Gold'),
		matte = pixels('Matte');
	// A 2x1 mask whose left pixel is opaque covers the left half of the artwork.
	const tiny = canvas((c) => c.fillRect(0, 0, 1, 1), 2, 1);
	const target = canvas();
	const c = target.getContext('2d')!;
	c.imageSmoothingEnabled = false;
	renderSticker(target, art, 'Matte', { regions: [{ material: 'Gold', mask: tiny }] });
	const data = c.getImageData(0, 0, N, N).data;
	near(at(data, 12, 44), at(gold, 12, 44));
	near(at(data, 52, 44), at(matte, 52, 44), 1);
});

it('applies overlapping regions in order, the later one on top', () => {
	const matte = pixels('Matte'),
		gold = pixels('Gold'),
		silver = pixels('Silver');
	const regions: StickerRegion[] = [
		{ material: 'Gold', mask: rect(0, 0, 36, N) },
		{ material: 'Silver', mask: rect(24, 0, 40, 40) }
	];
	const data = pixels('Matte', regions);
	near(at(data, 14, 48), at(gold, 14, 48));
	near(at(data, 30, 16), at(silver, 30, 16));
	near(at(data, 44, 16), at(silver, 44, 16));
	near(at(data, 30, 48), at(gold, 30, 48));
	near(at(data, 44, 48), at(matte, 44, 48), 1);
	keepsAlpha(data, 'overlap');

	const reversed = pixels('Matte', [...regions].reverse());
	near(at(reversed, 30, 16), at(gold, 30, 16));

	// A partial top region blends with the region under it, not with the base.
	const soft = pixels('Matte', [regions[0], { ...regions[1], strength: 0.5 }]);
	const mean = at(gold, 30, 16).map((v, i) => (v + at(silver, 30, 16)[i]) / 2);
	near(at(soft, 30, 16), mean, 4);
	// The base material can be restored on top of a region.
	const hole = pixels('Matte', [regions[0], { material: 'Matte', mask: rect(8, 36, 12, 12) }]);
	near(at(hole, 12, 40), at(matte, 12, 40));
	near(at(hole, 28, 40), at(gold, 28, 40));
});

it('keeps translucent artwork edges under soft and hard masks', () => {
	const feather = canvas((c) => {
		const fade = c.createLinearGradient(0, 0, N, 0);
		fade.addColorStop(0, '#000');
		fade.addColorStop(1, '#0000');
		c.fillStyle = fade;
		c.fillRect(0, 0, N, N);
	});
	for (const [label, regions] of [
		['feathered', [{ material: 'Gold', mask: feather }]],
		['over the soft edge', [{ material: 'Holo', mask: rect(40, 0, 24, N) }]],
		[
			'stacked',
			[
				{ material: 'Gold', mask: feather, strength: 0.7 },
				{ material: 'Sparkle', mask: rect(0, 20, N, 20, '#000000b0') },
				{ material: 'Silver', mask: feather, strength: 0.3 }
			]
		]
	] satisfies [string, StickerRegion[]][]) {
		const data = pixels('Gloss', regions);
		keepsAlpha(data, label);
		expect(at(data, 54, 40)[3]).toBeGreaterThan(40);
		expect(at(data, 54, 40)[3]).toBeLessThan(215);
		expect(at(data, 20, 28)[3]).toBeGreaterThan(100);
		expect(at(data, 20, 28)[3]).toBeLessThan(255);
		expect(at(data, 62, 40)).toEqual([0, 0, 0, 0]);
		expect([...data], `${label} is static`).toEqual([...pixels('Gloss', regions)]);
	}
});

it('lights regions with the same light as the base', () => {
	const mask = rect(0, 0, 28, N);
	const target = canvas(),
		whole = canvas();
	const paint = createStickerSurface(target, art, 'Matte', {
		regions: [{ material: 'Holo', mask }]
	})!;
	const reference = createStickerSurface(whole, art, 'Holo')!;
	for (const [x, y] of [
		[-0.7, 0.3],
		[0.5, -0.6]
	]) {
		paint(x, y);
		reference(x, y);
		const a = target.getContext('2d')!.getImageData(0, 0, N, N).data;
		const b = whole.getContext('2d')!.getImageData(0, 0, N, N).data;
		for (const [px, py] of [
			[12, 12],
			[20, 44],
			[16, 28]
		])
			near(at(a, px, py), at(b, px, py));
	}
});

const url = art.toDataURL();
const painted = () => document.querySelector('[data-sticker-layer][data-painted]');
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

it('coats a sticker with one visible frame and cleans up on unmount', async () => {
	const view = await render(Sticker, { src: url, alt: 'Card', material: 'Gold', class: 'size-24' });
	const img = page.getByRole('img', { name: 'Card' });
	await expect.element(img).toBeInTheDocument();
	await expect.poll(painted).not.toBeNull();
	const element = img.element() as HTMLImageElement;
	const layer = painted() as HTMLCanvasElement;
	expect(element.nextElementSibling).toBe(layer);
	expect(layer.getAttribute('aria-hidden')).toBe('true');
	expect(element.style.maskImage).toContain('transparent');
	expect(layer.getBoundingClientRect().width).toBe(element.getBoundingClientRect().width);

	await view.rerender({ material: 'Matte' });
	await expect.poll(() => document.querySelector('[data-sticker-layer]')).toBeNull();
	expect(element.style.maskImage).toBe('');
	await view.rerender({ material: 'Not a finish' as never });
	await frame();
	expect(document.querySelector('[data-sticker-layer]')).toBeNull();

	await view.rerender({ material: 'Holo', tilt: true });
	await expect.poll(painted).not.toBeNull();
	await view.unmount();
	expect(document.querySelector('[data-sticker-layer]')).toBeNull();
});

it('lets animated artwork play uncoated, and holds it still for reduced motion', async () => {
	const view = await render(Sticker, { src: url, alt: 'Loop', material: 'Gold', animated: true });
	await expect.element(page.getByRole('img', { name: 'Loop' })).toBeInTheDocument();
	await frame();
	await frame();
	expect(painted()).toBeNull();
	const img = page.getByRole('img', { name: 'Loop' }).element() as HTMLImageElement;
	expect(img.style.maskImage).toBe('');
	await view.unmount();

	const real = window.matchMedia.bind(window);
	vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
		query.includes('reduced-motion')
			? ({
					...real(query),
					matches: true,
					addEventListener() {},
					removeEventListener() {}
				} as never)
			: real(query)
	);
	await render(Sticker, { src: url, alt: 'Still', material: 'Gold', animated: true, tilt: true });
	await expect.poll(painted).not.toBeNull();
	const still = page.getByRole('img', { name: 'Still' }).element() as HTMLImageElement;
	still.parentElement!.dispatchEvent(
		new PointerEvent('pointermove', { bubbles: true, clientX: 5, clientY: 5, pointerType: 'mouse' })
	);
	await frame();
	await frame();
	expect(still.style.transform).toBe('');
});

it('tilts toward the pointer and returns to rest', async () => {
	await render(Sticker, { src: url, alt: 'Tilt', material: 'Holo', tilt: true, class: 'size-24' });
	await expect.poll(painted).not.toBeNull();
	const img = page.getByRole('img', { name: 'Tilt' }).element() as HTMLImageElement;
	const box = img.getBoundingClientRect();
	const move = (type: string, x: number, y: number) =>
		img.dispatchEvent(
			new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerType: 'mouse' })
		);
	move('pointermove', box.right - 2, box.top + 2);
	await expect.poll(() => img.style.transform).toContain('rotateY');
	expect((painted() as HTMLElement).style.transform).toBe(img.style.transform);
	img.parentElement!.dispatchEvent(new PointerEvent('pointerleave'));
	await expect.poll(() => img.style.transform, { timeout: 4000 }).toBe('');
});

it('shows the fallback when artwork fails and recovers with a new source', async () => {
	const onerror = vi.fn();
	const view = await render(Sticker, { src: 'data:image/png;base64,AAAA', alt: 'Broken', onerror });
	await expect.poll(() => onerror.mock.calls.length).toBe(1);
	expect(document.querySelector('[data-slot="sticker"]')).toBeNull();
	await view.rerender({ src: url, alt: 'Fixed' });
	await expect.element(page.getByRole('img', { name: 'Fixed' })).toBeInTheDocument();
});

it('tries a fallback source once before giving up', async () => {
	const onerror = vi.fn();
	const view = await render(Sticker, {
		src: 'data:image/png;base64,AAAA',
		fallbackSrc: url,
		alt: 'Spare',
		material: 'Gold',
		onerror
	});
	const img = page.getByRole('img', { name: 'Spare' });
	await expect.poll(() => (img.element() as HTMLImageElement).src).toBe(url);
	await expect.poll(painted).not.toBeNull();
	expect(onerror).not.toHaveBeenCalled();
	// Both fail: one report, then the fallback snippet's place. Nothing loops.
	await view.rerender({ fallbackSrc: 'data:image/png;base64,BBBB' });
	await expect.poll(() => onerror.mock.calls.length).toBe(1);
	await frame();
	expect(document.querySelector('[data-slot="sticker"]')).toBeNull();
	expect(onerror).toHaveBeenCalledOnce();
	// A fallback equal to the source is not tried again.
	await view.rerender({
		src: 'data:image/png;base64,CCCC',
		fallbackSrc: 'data:image/png;base64,CCCC'
	});
	await expect.poll(() => onerror.mock.calls.length).toBe(2);
	await view.rerender({ src: url });
	await expect.element(page.getByRole('img', { name: 'Spare' })).toBeInTheDocument();
});

it('cleans up a direct laminate, including spot regions on Matte', async () => {
	const host = document.createElement('div');
	host.style.cssText = 'display:grid;width:80px;height:80px';
	const image = new Image();
	image.src = url;
	image.style.cssText = 'grid-area:1/1;width:80px;height:80px';
	host.append(image);
	document.body.append(host);
	await image.decode();
	const coat = laminateSticker(image, {
		regions: [{ material: 'Gold', mask: rect(0, 0, 28, N) }]
	});
	await expect.poll(() => host.querySelector('[data-sticker-layer][data-painted]')).not.toBeNull();
	coat.update({});
	expect(host.querySelector('[data-sticker-layer]')).toBeNull();
	coat.update({ material: 'Sparkle' });
	await expect.poll(() => host.querySelector('[data-sticker-layer][data-painted]')).not.toBeNull();
	coat.destroy();
	expect(host.children).toHaveLength(1);
	expect(image.style.maskImage).toBe('');
	host.remove();
});

it('peels up on a drag, hides the original meanwhile and reports a drop on the target', async () => {
	const ondrop = vi.fn();
	const tray = document.createElement('div');
	tray.style.cssText = 'position:fixed;left:300px;top:300px;width:120px;height:80px';
	document.body.append(tray);
	await render(Sticker, {
		src: url,
		alt: 'Peel',
		material: 'Gloss',
		class: 'size-24',
		peel: { target: () => tray, ondrop }
	});
	await expect.poll(painted).not.toBeNull();
	const img = page.getByRole('img', { name: 'Peel' }).element() as HTMLImageElement;
	const anchor = img.parentElement!;
	const box = img.getBoundingClientRect();
	const x = box.left + 40,
		y = box.top + 40;
	const fire = (target: EventTarget, type: string, cx: number, cy: number) =>
		target.dispatchEvent(
			new PointerEvent(type, {
				bubbles: true,
				clientX: cx,
				clientY: cy,
				pointerId: 1,
				isPrimary: true,
				pointerType: 'mouse'
			})
		);
	fire(img, 'pointerdown', x, y);
	fire(window, 'pointermove', x + 30, y + 30);
	expect(anchor.hasAttribute('data-peeling')).toBe(true);
	expect(anchor.style.opacity).toBe('0');
	expect(document.querySelector('[data-sticker-peel]')?.children).toHaveLength(2);
	// Escape puts it back without a drop.
	window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
	await expect.poll(() => document.querySelector('[data-sticker-peel]')).toBeNull();
	expect(anchor.hasAttribute('data-peeling')).toBe(false);
	expect(anchor.style.opacity).toBe('');
	expect(ondrop).not.toHaveBeenCalled();

	fire(img, 'pointerdown', x, y);
	fire(window, 'pointermove', 360, 340);
	await frame();
	expect(tray.hasAttribute('data-sticker-over')).toBe(true);
	fire(window, 'pointerup', 360, 340);
	expect(ondrop).toHaveBeenCalledOnce();
	expect(tray.hasAttribute('data-sticker-over')).toBe(false);
	await expect.poll(() => document.querySelector('[data-sticker-peel]')).toBeNull();
	expect(anchor.hasAttribute('data-peeling')).toBe(false);
	tray.remove();
});

it('chooses a material by keyboard and previews each on the artwork', async () => {
	const onchange = vi.fn();
	await render(StickerMaterialPicker, { value: 'Matte', source: url, onchange });
	const group = page.getByRole('group', { name: 'Material' });
	await expect.element(group).toBeInTheDocument();
	expect(group.element().querySelectorAll('button')).toHaveLength(12);
	const sparkle = page.getByRole('button', { name: 'Sparkle', exact: true });
	(sparkle.element() as HTMLElement).focus();
	await sparkle.click();
	expect(onchange).toHaveBeenCalledWith('Sparkle');
	await expect.element(sparkle).toHaveAttribute('aria-pressed', 'true');
	await expect
		.element(page.getByRole('button', { name: 'Matte', exact: true }))
		.toHaveAttribute('aria-pressed', 'false');
	// Each swatch is the artwork in that finish.
	await expect
		.poll(() => {
			const swatch = sparkle.element().querySelector('canvas')!;
			return swatch.getContext('2d')!.getImageData(30, 60, 1, 1).data[3];
		})
		.toBe(255);
});
