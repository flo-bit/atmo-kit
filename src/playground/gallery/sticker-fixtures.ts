import type { StickerOption } from '#lib/stickers.js';

const shapes = [
	['Star', 'M50 6 63 33 94 37 71 59 77 91 50 76 23 91 29 59 6 37 37 33Z'],
	['Heart', 'M50 89 Q-7 50 11 24 Q26 4 50 26 Q75 4 89 24 Q107 50 50 89Z'],
	[
		'Flower',
		'M31 27 C28 1 72 1 69 27 C98 11 109 57 78 59 C99 85 57 105 50 76 C43 105 1 85 22 59 C-9 57 2 11 31 27Z'
	],
	['Cloud', 'M28 78 C1 78 1 42 21 41 C19 14 54 4 67 31 C85 23 94 40 89 51 C104 66 89 78 77 78Z']
];
const colors = [
	['Lemon', '#ffda65'],
	['Rose', '#ff94ad'],
	['Sky', '#8cd5ff'],
	['Lilac', '#c3acff']
];
const face = 'M38 46v4m24-4v4M44 56q6 8 12 0';
const svg = (turn: number, body: string) =>
	`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512"><g transform="rotate(${turn} 50 50)" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`)}`;

export const stickerOptions: StickerOption[] = colors.flatMap(([label, color], i) =>
	shapes.map(([shape, path], j) => {
		const key = String.fromCharCode(97 + i * 4 + j);
		return {
			uri: `at://did:plc:abcdefghijklmnopqrstuvwx/blue.moji.collection.item/${key}`,
			cid: `bafyrei${key.repeat(51)}a`,
			name: `${label} ${shape}`,
			alt: `Smiling ${label.toLowerCase()} ${shape.toLowerCase()}`,
			sticker: { cid: `bafkrei${key.repeat(51)}a`, mimeType: 'image/png' as const },
			previewUrl: svg(
				(i + j) % 2 ? 10 : -10,
				`<g stroke="#27252d" stroke-width="4"><path d="${path}" fill="${color}"/><path d="${face}" fill="none"/></g>`
			)
		};
	})
);

/**
 * Booksky designs as an app would hand them over: the clean image, the finished preview (here
 * only a white edge round the same picture) and the finish fields of the record.
 */
export const bookskyDesigns = (
	[
		['Glossy heart', 1, '#e8364f', { finish: 'vinyl', edge: 'white' }],
		['Foil star', 0, '#2e9e4f', { finish: 'foil', edge: 'none' }],
		['Holo cloud', 3, '#8cd5ff', { finish: 'holo', edge: 'white' }],
		['Prism flower', 2, '#3b5cc4', { finish: 'glitter', edge: 'none' }],
		['Tinted prism heart', 1, '#d23a3a', { finish: 'coloredGlitter', edge: 'white' }],
		['Sequin star', 0, '#ffda65', { finish: 'dotGlitter', edge: 'white' }],
		['Washi cloud', 3, '#ff94ad', { finish: 'washi', edge: 'none' }],
		[
			'Hex flakes on foil',
			2,
			'#c3acff',
			{
				finish: 'glitter',
				layers: { base: 'foil', glitter: 'hex', density: 35, gloss: 100 },
				renderer: 2,
				edge: 'white',
				edgeWidth: 28
			}
		]
	] as const
).map(([name, shape, color, fields]) => {
	const path = `<path d="${shapes[shape][1]}" fill="${color}" transform="translate(12 12) scale(.76)"/>`;
	const width = (('edgeWidth' in fields ? fields.edgeWidth : 66) / 1000) * 2 * 96.8;
	return {
		name,
		image: svg(0, path),
		preview: svg(
			0,
			fields.edge === 'white'
				? `<path d="${shapes[shape][1]}" fill="#f8f5ef" stroke="#f8f5ef" stroke-width="${width / 0.76}" transform="translate(12 12) scale(.76)"/>${path}`
				: path
		),
		record: {
			$type: 'app.booksky.sticker.design',
			art: { $type: 'app.booksky.sticker.defs#emojiArt', emoji: '⭐' },
			renderer: 1,
			...fields
		}
	};
});

/** Covers only the first sticker's outline and face, in the same coordinates as its artwork. */
export const outlineMask = svg(
	-10,
	`<path d="${shapes[0][1]}" fill="none" stroke="#000" stroke-width="4"/><path d="${face}" fill="none" stroke="#000" stroke-width="4"/>`
);
