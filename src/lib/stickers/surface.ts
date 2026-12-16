import { stickerMaterialOf, type StickerMaterial } from './data.js';
import { glitter, gloss, holo, matte, pearl, washi, type Finish } from './finishes.js';
import { confetti, metal, prismatic, sparkle, type Area } from './foil.js';

type Context = CanvasRenderingContext2D;
/** Anything Canvas 2D can draw. Cross-origin images are fine: pixels are never read. */
export type StickerArtwork = HTMLImageElement | HTMLCanvasElement | ImageBitmap | OffscreenCanvas;
/** Repaints one complete frame for a light position. Both axes run from -1 to 1. */
export type StickerLight = (x: number, y: number) => void;
/**
 * A second material on part of the artwork, for example spot foil.
 *
 * `mask` is in artwork coordinates: it is stretched over the exact rectangle the artwork is
 * drawn into, whatever its own resolution. Only its alpha channel counts; colour is ignored.
 * Coverage is mask alpha times `strength`, so soft mask edges blend smoothly.
 */
export type StickerRegion = {
	material: StickerMaterial;
	mask: StickerArtwork;
	/** 0 to 1, default 1. Scales the mask's alpha. */
	strength?: number;
};
export type StickerRenderOptions = {
	/** Applied in order over the base material. Later regions cover earlier ones. */
	regions?: readonly StickerRegion[];
	/**
	 * Canvas pixels per displayed CSS pixel. Sparkle, Confetti and Prismatic size their pieces
	 * by the displayed size of the artwork, not by the canvas. Defaults to treating the canvas
	 * as a 512px sticker, which suits off-screen previews at any resolution.
	 */
	ratio?: number;
};

export function stickerArtworkSize(source: StickerArtwork): [number, number] {
	return 'naturalWidth' in source
		? [source.naturalWidth, source.naturalHeight]
		: [source.width, source.height];
}

// A CDN image can be drawn into a display canvas but its pixels can't be read
// or uploaded to a WebGL texture. Derive the relief from alpha by compositing.
export function buffer(w: number, h: number) {
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	return c.getContext('2d')!;
}

// Cast the *outside* of the silhouette inward. Soft and tight shadows together
// form the rounded shoulder and fine sealed edge, including around cutouts.
function bevel(ctx: Context, art: (c: Context) => void, metallic: boolean) {
	const { width: w, height: h } = ctx.canvas;
	const size = Math.min(w, h);
	const pad = Math.ceil(size * 0.2);
	const mask = buffer(w + 2 * pad, h + 2 * pad);
	mask.fillRect(0, 0, mask.canvas.width, mask.canvas.height);
	mask.translate(pad, pad);
	mask.globalCompositeOperation = 'destination-out';
	art(mask);
	ctx.save();
	function inset(x: number, y: number, blur: number, color: string) {
		// Keep the mask itself off-canvas; only its shadow is in the image.
		ctx.shadowOffsetX = 2 * w + size * x;
		ctx.shadowOffsetY = size * y;
		ctx.shadowBlur = size * blur;
		ctx.shadowColor = color;
		ctx.drawImage(mask.canvas, -2 * w - pad, -pad);
	}
	inset(-0.002, -0.006, 0.012, metallic ? '#35152189' : '#27113954');
	inset(0.003, 0.007, 0.01, metallic ? '#fffdeeff' : '#ffffffbb');
	if (metallic) inset(-0.002, -0.002, 0.003, '#fffdeeab');
	ctx.restore();
}

export type Bounds = [left: number, top: number, width: number, height: number];

/** The rounded shoulder of a silhouette, tapered where the artwork is cropped straight. */
export function relief(
	w: number,
	h: number,
	art: (c: Context) => void,
	[left, top, dw, dh]: Bounds,
	metallic: boolean
) {
	const relief = buffer(w, h);
	bevel(relief, art, metallic);
	// A straight crop isn't a physical edge. Taper the bevel at the source bounds.
	relief.globalCompositeOperation = 'destination-in';
	for (const fade of [
		relief.createLinearGradient(left, 0, left + dw, 0),
		relief.createLinearGradient(0, top, 0, top + dh)
	]) {
		fade.addColorStop(0, 'transparent');
		fade.addColorStop(0.065, 'black');
		fade.addColorStop(0.935, 'black');
		fade.addColorStop(1, 'transparent');
		relief.fillStyle = fade;
		relief.fillRect(0, 0, w, h);
	}
	return relief.canvas;
}

// Cache contours and shading once per artwork, size and material, without pixel readback.
function painter(
	ctx: Context,
	art: (c: Context) => void,
	bounds: Bounds,
	kind: StickerMaterial,
	ratio: number
): StickerLight {
	const { width: w, height: h } = ctx.canvas;
	const [left, top, dw, dh] = bounds;
	const metallic = kind === 'Gold' || kind === 'Silver' || kind === 'Rose Gold';
	const shoulder =
		kind === 'Gloss' || kind === 'Pearl' || metallic || kind === 'Confetti'
			? relief(w, h, art, bounds, metallic)
			: undefined;
	// Flakes and facets are laid out once for the art's box and displayed size.
	const area: Area = { x: left, y: top, w: dw, h: dh, ratio };
	const finish: Finish = metallic
		? metal(kind, art)
		: kind === 'Prismatic'
			? prismatic(area)
			: kind === 'Confetti'
				? confetti(area)
				: kind === 'Sparkle'
					? sparkle(area)
					: {
							Matte: matte,
							Gloss: gloss,
							Washi: washi,
							Pearl: pearl,
							Holo: holo,
							Glitter: glitter
						}[kind];
	return (lx, ly) => {
		ctx.clearRect(0, 0, w, h);
		ctx.save();
		// Return one complete frame. Source-atop preserves the original alpha at
		// every stroke. Opaque metal gets its silhouette exactly once instead.
		if (metallic) {
			finish(ctx, lx, ly);
			ctx.globalCompositeOperation = 'destination-in';
			art(ctx);
		} else {
			art(ctx);
		}
		ctx.globalCompositeOperation = 'source-atop';
		if (!metallic) finish(ctx, lx, ly);
		if (shoulder) {
			if (metallic) ctx.globalAlpha = 0.8 + 0.2 * Math.sin(3 * lx + 2 * ly);
			ctx.drawImage(shoulder, 0, 0);
		}
		ctx.restore();
	};
}

/**
 * Prepares `target` to show `source` in a material and returns the function that paints a
 * frame. Nothing is drawn until it is called. Returns `undefined` while the artwork or the
 * canvas has no size (an image that is still loading or failed).
 *
 * The artwork is fitted and centred like `object-fit: contain`. Every frame has exactly the
 * artwork's alpha. Call again after the artwork or the canvas size changes.
 *
 * With `regions`, each one cross-fades from the picture so far to a complete frame of its own
 * material by its coverage: `result = result * (1 - coverage) + region * coverage`. Outside all
 * regions the base material shows. Every region uses the same light as the base.
 */
export function createStickerSurface(
	target: HTMLCanvasElement,
	source: StickerArtwork,
	material: StickerMaterial = 'Matte',
	{ regions = [], ratio }: StickerRenderOptions = {}
): StickerLight | undefined {
	const w = target.width,
		h = target.height,
		ctx = target.getContext('2d');
	const density = Number(ratio) > 0 ? Number(ratio) : Math.max(w, h) / 512;
	const [sw, sh] = stickerArtworkSize(source);
	if (!ctx || !sw || !sh || !w || !h) return;
	const scale = Math.min(w / sw, h / sh),
		dw = sw * scale,
		dh = sh * scale;
	const bounds: Bounds = [(w - dw) / 2, (h - dh) / 2, dw, dh];
	const art = (c: Context) => c.drawImage(source, ...bounds);
	const kind = stickerMaterialOf(material);
	const base = painter(ctx, art, bounds, kind, density);

	// Regions that can't change a pixel cost nothing, including the whole no-mask path.
	const spots = regions.flatMap(({ material, mask, strength = 1 }) => {
		const alpha = Math.min(1, Number(strength));
		const [mw, mh] = mask ? stickerArtworkSize(mask) : [0, 0];
		return alpha > 0 && mw && mh ? [{ kind: stickerMaterialOf(material), mask, alpha }] : [];
	});
	while (spots[0]?.kind === kind) spots.shift();
	if (!spots.length) return base;

	const frames = new Map<StickerMaterial, { ctx: Context; paint: StickerLight }>();
	for (const spot of spots) {
		if (frames.has(spot.kind)) continue;
		const layer = buffer(w, h);
		frames.set(spot.kind, { ctx: layer, paint: painter(layer, art, bounds, spot.kind, density) });
	}
	const cut = buffer(w, h);
	return (lx, ly) => {
		base(lx, ly);
		const fresh = new Set<StickerMaterial>();
		ctx.save();
		for (const { kind, mask, alpha } of spots) {
			const frame = frames.get(kind)!;
			if (!fresh.has(kind)) frame.paint(lx, ly);
			fresh.add(kind);
			// Both frames carry the artwork's alpha, so removing coverage from one
			// and adding the same coverage of the other leaves that alpha unchanged.
			cut.globalAlpha = 1;
			cut.globalCompositeOperation = 'copy';
			cut.drawImage(frame.ctx.canvas, 0, 0);
			cut.globalCompositeOperation = 'destination-in';
			cut.globalAlpha = alpha;
			cut.drawImage(mask, ...bounds);
			ctx.globalCompositeOperation = 'destination-out';
			ctx.globalAlpha = alpha;
			ctx.drawImage(mask, ...bounds);
			ctx.globalCompositeOperation = 'lighter';
			ctx.globalAlpha = 1;
			ctx.drawImage(cut.canvas, 0, 0);
		}
		ctx.restore();
	};
}

/** Light position of a sticker lying still: a soft highlight from the upper left. */
export const STICKER_REST_LIGHT = { x: -0.08, y: 0 } as const;

/**
 * Draws one static frame, for thumbnails, swatches and previews. Returns the same painter
 * as `createStickerSurface` for later light changes, or `undefined` if nothing was drawn.
 */
export function renderSticker(
	target: HTMLCanvasElement,
	source: StickerArtwork,
	material: StickerMaterial = 'Matte',
	options: StickerRenderOptions & { light?: { x: number; y: number } } = {}
) {
	const paint = createStickerSurface(target, source, material, options);
	const { x, y } = options.light ?? STICKER_REST_LIGHT;
	paint?.(x, y);
	return paint;
}
