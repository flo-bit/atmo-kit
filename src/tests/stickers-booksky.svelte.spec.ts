import { afterEach, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { BookskySticker } from '../lib/stickers.js';
import { readBookskyLook, type BookskyLook } from '../lib/stickers-data.js';
import {
	createBookskySurface,
	createStickerSurface,
	stickerMaterials
} from '../lib/stickers-render.js';
import { sequinField } from '../lib/stickers/booksky-surface.js';
import { stickerDesignRecipe } from '../lib/stickers/booksky.js';

const N = 96;
function canvas(draw?: (c: CanvasRenderingContext2D) => void, w = N, h = N) {
	const el = document.createElement('canvas');
	el.width = w;
	el.height = h;
	draw?.(el.getContext('2d')!);
	return el;
}
// A card with a soft right edge and a see-through band, well inside the canvas.
const art = canvas((c) => {
	c.fillStyle = '#d6336c';
	c.fillRect(32, 32, 24, 32);
	c.clearRect(32, 44, 24, 6);
	c.fillStyle = '#1c7ed680';
	c.fillRect(32, 44, 24, 6);
	const edge = c.createLinearGradient(56, 0, 64, 0);
	edge.addColorStop(0, '#d6336c');
	edge.addColorStop(1, '#d6336c00');
	c.fillStyle = edge;
	c.fillRect(56, 32, 8, 32);
});
const read = (el: HTMLCanvasElement) =>
	el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data;
const alphaOf = (data: Uint8ClampedArray) => data.filter((_, i) => i % 4 === 3);
const at = (data: Uint8ClampedArray, x: number, y: number) => [
	...data.subarray((y * N + x) * 4, (y * N + x) * 4 + 4)
];
const source = alphaOf(read(art));
const DEFS = 'app.booksky.sticker.defs#';
function lookOf(extra: Record<string, unknown>): BookskyLook {
	const { look } = readBookskyLook({
		art: { $type: `${DEFS}emojiArt`, emoji: '🎂' },
		finish: 'vinyl',
		renderer: 1,
		edge: 'none',
		...extra
	});
	if (!look) throw Error('unreadable');
	return look;
}
function frame(
	look: BookskyLook,
	light: [number, number] = [-0.08, 0],
	backing?: HTMLCanvasElement
) {
	const target = canvas();
	const paint = createBookskySurface(target, art, look, { backing });
	expect(paint).toBeTypeOf('function');
	paint!(...light);
	return read(target);
}
const finishes = ['vinyl', 'foil', 'holo', 'glitter', 'coloredGlitter', 'dotGlitter', 'washi'];
const stacks: Record<string, unknown>[] = [
	...finishes.map((finish) => ({ finish })),
	{ layers: { base: 'foil', glitter: 'hex', density: 30, gloss: 100 } },
	{ layers: { base: 'holo', glitter: 'sequins', density: 50, tinted: true } },
	{ layers: { base: 'washi', glitter: 'prism', density: 60, gloss: 40, tinted: true } },
	{ layers: {} }
];

afterEach(() => vi.restoreAllMocks());

it('keeps exactly the clean image alpha for every finish and layer stack cut flush', () => {
	for (const stack of stacks)
		for (const light of [
			[-0.08, 0],
			[0.9, -0.7],
			[-1, 1]
		] as [number, number][]) {
			const alpha = alphaOf(frame(lookOf(stack), light));
			let worst = 0;
			for (let i = 0; i < alpha.length; i++)
				worst = Math.max(worst, Math.abs(alpha[i] - source[i]));
			expect(worst, `${JSON.stringify(stack)} at ${light}`).toBeLessThanOrEqual(2);
		}
});

it('gives each finish its own look and moves it with the light', () => {
	const seen = new Set<string>();
	for (const finish of finishes) {
		const look = lookOf({ finish });
		const rest = frame(look);
		expect([...rest], `${finish} is static`).toEqual([...frame(look)]);
		seen.add(rest.join());
		expect([...frame(look, [0.8, -0.6])], `${finish} catches the light`).not.toEqual([...rest]);
	}
	expect(seen.size).toBe(finishes.length);
	// The layers are read, not just the finish name.
	const loose = frame(lookOf({ finish: 'glitter', layers: { glitter: 'hex', density: 20 } }));
	const packed = frame(lookOf({ finish: 'glitter', layers: { glitter: 'hex', density: 100 } }));
	expect([...loose]).not.toEqual([...packed]);
	expect([...frame(lookOf({ layers: { base: 'print', gloss: 0 } }))]).not.toEqual([
		...frame(lookOf({ layers: { base: 'print', gloss: 100 } }))
	]);
	const clear = lookOf({ layers: { glitter: 'prism' } });
	expect([...frame({ ...clear, tinted: true })]).not.toEqual([...frame(clear)]);
});

it('grows a white die-cut edge by the stated width without thinning the picture', () => {
	const flush = frame(lookOf({ edge: 'none' }));
	const edged = frame(lookOf({ edge: 'white' }));
	const thin = frame(lookOf({ edge: 'white', renderer: 2, edgeWidth: 20 }));
	const wide = frame(lookOf({ edge: 'white', renderer: 2, edgeWidth: 150 }));
	// 6.6% of a 96px sticker is about 6px of paper left of the card at x=32.
	expect(at(flush, 28, 38)[3]).toBe(0);
	expect(at(edged, 28, 38)[3]).toBeGreaterThan(250);
	expect(at(edged, 22, 38)[3]).toBe(0);
	expect(at(thin, 28, 38)[3]).toBe(0);
	expect(at(thin, 31, 38)[3]).toBeGreaterThan(200);
	expect(at(wide, 21, 38)[3]).toBeGreaterThan(250);
	// The edge is paper, not picture, and the see-through band now sits on it.
	const [r, g, b] = at(edged, 28, 38);
	expect(Math.min(r, g, b)).toBeGreaterThan(200);
	expect(at(edged, 44, 47)[3]).toBeGreaterThan(250);
	// Nowhere does an edge remove alpha.
	const before = alphaOf(flush),
		after = alphaOf(edged);
	for (let i = 0; i < before.length; i++) expect(after[i]).toBeGreaterThanOrEqual(before[i] - 2);
	// Metal and prism glitter stay on the picture: the edge is the same paper under both.
	expect(at(frame(lookOf({ edge: 'white', finish: 'foil' })), 27, 60).slice(0, 3)).toEqual(
		at(frame(lookOf({ edge: 'white', finish: 'glitter', layers: {} })), 27, 60).slice(0, 3)
	);
});

it('takes the die-cut outline from a preview silhouette and never its colours', () => {
	const silhouette = (color: string) =>
		canvas((c) => {
			c.fillStyle = color;
			c.beginPath();
			c.arc(48, 48, 40, 0, 2 * Math.PI);
			c.fill();
		});
	const look = lookOf({ edge: 'white' });
	const green = frame(look, undefined, silhouette('#00ff00')),
		black = frame(look, undefined, silhouette('#000000'));
	// Nearly clear rim pixels carry no reliable colour; everywhere else the frames agree.
	let worst = 0;
	for (let i = 0; i < green.length; i += 4) {
		worst = Math.max(worst, Math.abs(green[i + 3] - black[i + 3]));
		if (green[i + 3] > 64)
			for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(green[i + k] - black[i + k]));
	}
	expect(worst).toBeLessThan(6);
	expect(at(green, 12, 48)[3]).toBeGreaterThan(250);
	expect(at(green, 2, 2)[3]).toBe(0);
	const [r, g, b] = at(green, 12, 48);
	expect(Math.min(r, g, b)).toBeGreaterThan(200);
	// Another aspect ratio is not the same layout, so the edge is grown instead.
	const grown = frame(look);
	const wide = canvas((c) => c.fillRect(0, 0, 200, 96), 200, 96);
	expect([...frame(look, undefined, wide)]).toEqual([...grown]);
	// Flush designs ignore it altogether.
	const flush = lookOf({ edge: 'none' });
	expect([...frame(flush, undefined, silhouette('#00ff00'))]).toEqual([...frame(flush)]);
});

it('paints an Atmo preset exactly as that material, once', () => {
	const image = { $type: 'blob', ref: { $link: 'a' }, mimeType: 'image/png', size: 1 };
	for (const material of stickerMaterials) {
		const look = lookOf({
			art: { $type: `${DEFS}imageArt`, image, alt: '' },
			image,
			outline: false,
			...stickerDesignRecipe(material)
		});
		expect(look.material).toBe(material);
		const expected = canvas();
		createStickerSurface(expected, art, material)!(-0.3, 0.2);
		expect([...frame(look, [-0.3, 0.2])], material).toEqual([...read(expected)]);
	}
});

it('scatters round sequins by density and waits for artwork without a size', () => {
	const all = sequinField(256, 256),
		half = sequinField(256, 256, 0.5);
	expect(all.length).toBeGreaterThan(500);
	expect(half.length).toBe(Math.round(all.length / 2));
	expect(sequinField(256, 256, 0)).toHaveLength(0);
	for (const p of all) expect(p.r).toBeGreaterThan(0);
	expect(createBookskySurface(canvas(), new Image(), lookOf({}))).toBeUndefined();
	expect(createBookskySurface(canvas(undefined, 0, 0), art, lookOf({}))).toBeUndefined();
});

const clean = art.toDataURL();
const finished = canvas((c) => {
	c.fillStyle = '#f8f5ef';
	c.fillRect(24, 24, 48, 48);
	c.drawImage(art, 0, 0);
}).toDataURL();
const cleanImage = () => document.querySelector<HTMLImageElement>('img.clean');
const layer = () => document.querySelector('[data-sticker-layer][data-painted]');
const root = () => document.querySelector<HTMLElement>('[data-slot="booksky-sticker"]')!;
const fire = (target: EventTarget, type: string) =>
	target.dispatchEvent(new PointerEvent(type, { bubbles: type !== 'pointerenter' }));

it('requests the clean image only on hover, focus or touch and gives the canvas back after', async () => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
	try {
		const link = document.createElement('a');
		link.href = '#apple';
		// Away from the corner the real pointer is parked in, wherever the page has put it.
		link.style.cssText = 'position:fixed;left:120px;top:120px;width:96px;height:96px';
		document.body.append(link);
		// The sticker asks the browser whether it is hovered before it gives its canvas back,
		// and the pointer of this browser is wherever the test file before this one left it.
		// So hover and leave with that pointer, not with events that it would contradict.
		const left = () =>
			new Promise((resolve) => link.addEventListener('pointerleave', resolve, { once: true }));
		await userEvent.unhover(link);
		expect(link.matches(':hover')).toBe(false);
		await render(BookskySticker, {
			target: link,
			props: { preview: finished, image: clean, look: lookOf({ edge: 'white' }), alt: 'Apple' }
		});
		const preview = page.getByRole('img', { name: 'Apple' });
		await expect.element(preview).toBeInTheDocument();
		// At rest it is one image: no canvas, and the clean image was never requested.
		expect(link.querySelectorAll('img')).toHaveLength(1);
		expect(link.querySelector('canvas')).toBeNull();
		expect(preview.element().getAttribute('src')).toBe(finished);

		await userEvent.hover(link);
		expect(link.matches(':hover')).toBe(true);
		await expect.poll(layer).not.toBeNull();
		expect(cleanImage()?.getAttribute('src')).toBe(clean);
		expect(cleanImage()?.getAttribute('aria-hidden')).toBe('true');
		expect(root().hasAttribute('data-painted')).toBe(true);
		// Exactly one picture is visible, and the link still gets the click.
		await expect.poll(() => getComputedStyle(preview.element()).opacity).toBe('0');
		expect(getComputedStyle(cleanImage()!).opacity).toBe('0');
		expect(getComputedStyle(cleanImage()!).pointerEvents).toBe('none');
		expect(getComputedStyle(layer()!).pointerEvents).toBe('none');

		// While the pointer is still on it, a stray leave does not take the canvas away.
		fire(link, 'pointerleave');
		vi.advanceTimersByTime(800);
		await Promise.resolve();
		expect(link.querySelector('canvas')).not.toBeNull();
		const gone = left();
		await userEvent.unhover(link);
		await gone;
		expect(link.matches(':hover')).toBe(false);
		vi.advanceTimersByTime(800);
		await expect.poll(() => link.querySelector('canvas')).toBeNull();
		expect(cleanImage()).toBeNull();
		expect(root().hasAttribute('data-painted')).toBe(false);
		await expect.poll(() => getComputedStyle(preview.element()).opacity).toBe('1');

		// Keyboard focus on the surrounding link counts, and so does a touch.
		link.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
		await expect.poll(layer).not.toBeNull();
		link.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
		vi.advanceTimersByTime(800);
		await expect.poll(() => link.querySelector('canvas')).toBeNull();
		fire(link, 'pointerdown');
		await expect.poll(layer).not.toBeNull();
		link.remove();
	} finally {
		vi.useRealTimers();
	}
});

it('keeps the preview when a design cannot be drawn or its clean image fails', async () => {
	const view = await render(BookskySticker, {
		preview: finished,
		image: clean,
		look: undefined,
		alt: 'Portrait',
		interactive: 'always'
	});
	await expect.element(page.getByRole('img', { name: 'Portrait' })).toBeInTheDocument();
	expect(cleanImage()).toBeNull();
	expect(document.querySelector('canvas')).toBeNull();

	// A broken first source falls through to the next, then to the preview alone.
	const look = lookOf({ edge: 'white' });
	await view.rerender({ look, image: ['data:image/png;base64,AAAA', clean], alt: 'Second' });
	await expect.poll(layer).not.toBeNull();
	expect(cleanImage()?.getAttribute('src')).toBe(clean);

	await view.rerender({ image: ['data:image/png;base64,AAAA'], alt: 'Broken' });
	await expect.poll(cleanImage).toBeNull();
	expect(document.querySelector('canvas')).toBeNull();
	const preview = page.getByRole('img', { name: 'Broken' }).element();
	await expect.poll(() => getComputedStyle(preview).opacity).toBe('1');
	expect(root().hasAttribute('data-painted')).toBe(false);

	await view.rerender({ image: clean, interactive: false, alt: 'Still' });
	expect(cleanImage()).toBeNull();
	await view.rerender({ image: undefined, interactive: 'always' });
	expect(cleanImage()).toBeNull();
});

it('falls back through preview sources and cleans up on unmount', async () => {
	const view = await render(BookskySticker, {
		preview: ['data:image/png;base64,AAAA', finished],
		image: clean,
		look: lookOf({ finish: 'holo' }),
		alt: 'Owl',
		interactive: 'always'
	});
	const preview = page.getByRole('img', { name: 'Owl' });
	await expect.poll(() => preview.element().getAttribute('src')).toBe(finished);
	await expect.poll(layer).not.toBeNull();
	const frames = vi.spyOn(window, 'requestAnimationFrame');
	await view.unmount();
	expect(document.querySelector('[data-sticker-layer]')).toBeNull();
	expect(document.querySelector('[data-slot="booksky-sticker"]')).toBeNull();
	await new Promise((done) => setTimeout(done, 60));
	expect(frames).not.toHaveBeenCalled();
});
