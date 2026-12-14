import { expect, it } from 'vitest';
import * as logos from '../lib/logos-data.js';

// Audit the actual bundled images, including both versions of each mark.
const tags = new Set(
	'svg g defs circle rect path clipPath linearGradient stop filter feBlend feColorMatrix feComposite feFlood feGaussianBlur feOffset'.split(
		' '
	)
);
const attributes = new Set(
	'xmlns viewBox width height x y rx cx cy r d transform fill fill-opacity fill-rule stroke stroke-linecap stroke-linejoin stroke-width clip-path clip-rule id filter filterUnits color-interpolation-filters flood-opacity in in2 k2 k3 mode operator result stdDeviation type values dy gradientUnits offset stop-color x1 x2 y1 y2'.split(
		' '
	)
);

it('only ships self-contained SVG shapes, paints and local filter references', async () => {
	const parser = new DOMParser();
	for (const logo of Object.values(logos)) {
		for (const src of new Set([logo.src, logo.mono])) {
			expect(src).toMatch(/^data:image\/svg\+xml,/);
			const svg = decodeURIComponent(src.slice(src.indexOf(',') + 1));
			expect(svg).not.toMatch(/<\?|<!|\\|\/\*/);
			const doc = parser.parseFromString(svg, 'image/svg+xml');
			expect(doc.documentElement.localName).toBe('svg');
			for (const node of doc.querySelectorAll('*')) {
				expect(tags.has(node.tagName), node.tagName).toBe(true);
				for (const { name, value } of node.attributes) {
					expect(attributes.has(name), name).toBe(true);
					if (name === 'xmlns') expect(value).toBe('http://www.w3.org/2000/svg');
					else if (/url/i.test(value)) {
						expect(value).toMatch(/^url\(#[\w-]+\)$/);
						expect(doc.getElementById(value.slice(5, -1))).not.toBeNull();
					} else expect(value).not.toMatch(/:|\/\//);
				}
			}
			const image = new Image();
			image.src = src;
			await image.decode();
			expect(image.naturalWidth).toBeGreaterThan(0);
			if (src === logo.mono && logo.id.startsWith('atmo')) {
				// At favicon size, require both visible strokes and open negative space.
				const canvas = document.createElement('canvas');
				canvas.width = canvas.height = 16;
				const context = canvas.getContext('2d')!;
				context.drawImage(image, 0, 0, 16, 16);
				const pixels = context.getImageData(0, 0, 16, 16).data;
				const ink = pixels
					.filter((_, i) => i % 4 === 3)
					.reduce((sum, alpha) => sum + alpha / 255, 0);
				expect(ink, logo.id).toBeGreaterThan(20);
				expect(ink, logo.id).toBeLessThan(160);
			}
		}
	}
});
