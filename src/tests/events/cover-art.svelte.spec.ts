import { expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { renderPresetThumbnail } from '../../lib/events/editor/save.js';
import { eventCoverDesigns } from '../../lib/events/thumbnails/designs.js';

it('exports every design to a square PNG including multilingual text', async () => {
	const sheet = document.createElement('div');
	sheet.style.cssText = 'display:grid;grid-template-columns:repeat(4,280px);gap:10px';
	document.body.append(sheet);
	const urls: string[] = [];
	try {
		for (const [seed, design] of eventCoverDesigns.entries()) {
			const file = await renderPresetThumbnail({
				design,
				seed: seed * 174289,
				name: [
					'Coffee & Code',
					'東京で音楽を楽しむ週末',
					'Florian’s Winter Party',
					'لقاء الموسيقى'
				][seed % 4],
				dateStr: 'Sat, Jan 23',
				accent: ['blue', 'pink', 'amber', 'violet'][seed % 4]
			});
			expect(file?.type).toBe('image/png');
			const img = new Image(280, 280);
			img.src = URL.createObjectURL(file!);
			urls.push(img.src);
			await img.decode();
			expect([img.naturalWidth, img.naturalHeight]).toEqual([800, 800]);
			sheet.append(img);
		}
		if (import.meta.env.VITE_REVIEW_SCREENSHOTS) await page.screenshot();
	} finally {
		sheet.remove();
		urls.forEach((url) => URL.revokeObjectURL(url));
	}
});
