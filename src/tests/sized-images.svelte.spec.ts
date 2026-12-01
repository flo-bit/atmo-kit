import { page } from 'vitest/browser';
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import ArticleView from '../lib/articles/ArticleView.svelte';
import { parseArticleText } from '../lib/articles.js';
import '../routes/layout.css';

const article = { title: 'Pictures', publishedAt: '2026-11-01T12:00:00Z' };
/** Test names in place of real CIDs. */
const text = (names: string[]) =>
	parseArticleText(names.map((name) => `![${name}](cid:${name})`).join('\n\n'), (url) =>
		url.startsWith('cid:')
	);

/** A blob: image of a known size, as an upload not yet loaded from the network would be. */
function picture(width: number, height: number) {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#888"/></svg>`;
	return URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
}

const size = (element: Element) => {
	const rect = element.getBoundingClientRect();
	return [Math.round(rect.width), Math.round(rect.height)];
};

afterEach(async () => {
	await page.viewport(1280, 900);
});

describe('sized article images', () => {
	// 800px tall window: 90dvh is 720px. The column is 672px wide.
	const images = { tall: [1200, 2400], small: [200, 100], wide: [1600, 900] } as const;
	const expected = { tall: [360, 720], small: [200, 100], wide: [672, 378] };

	it('keeps their space before they load and are not stretched after', async () => {
		await page.viewport(1000, 800);
		const sources = Object.fromEntries(
			Object.entries(images).map(([name, [width, height]]) => [name, picture(width, height)])
		);
		// Before: the addresses do not load yet, so only the size given can shape the box.
		const { container, rerender } = await render(ArticleView, {
			article,
			class: 'max-w-[672px]',
			content: text(Object.keys(images)),
			imageSrc: (url: string) => {
				const name = url.slice(4) as keyof typeof images;
				const [width, height] = images[name];
				return { src: `/never-loads/${name}.png`, width, height, loading: 'eager' };
			}
		});
		const boxes = () =>
			Object.fromEntries(
				[...container.querySelectorAll('figure > img')].map((img) => [
					img.getAttribute('alt'),
					size(img)
				])
			);
		await expect.poll(boxes).toEqual(expected);

		await rerender({
			imageSrc: (url: string) => {
				const name = url.slice(4) as keyof typeof images;
				const [width, height] = images[name];
				return { src: sources[name], width, height, loading: 'eager' };
			}
		});
		await expect
			.poll(() =>
				[...container.querySelectorAll('figure > img')].every(
					(img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth
				)
			)
			.toBe(true);
		expect(boxes()).toEqual(expected);
	});

	it('shows only safe candidates, whole dimensions and valid loading hints', async () => {
		const { container } = await render(ArticleView, {
			article,
			cover: {
				src: '/c.webp',
				srcset: '   ',
				sizes: '672px',
				width: 1600,
				fetchpriority: 'high'
			},
			content: text(['a', 'b', 'c', 'd', 'e']),
			imageSrc: (url: string) =>
				({
					'cid:a': {
						src: '/a.webp',
						srcset:
							'/cdn-cgi/image/width=1000,format=auto/a.jpg 1000w, javascript:alert(1) 1w, /a 0w, /a 1000w 2x, /a.webp 2x, //evil.example/a 10w, https://u:p@cdn.example/a 20w, /a-2000.webp 2000w',
						sizes: '  ',
						width: 800.4,
						height: 600
					},
					'cid:b': { src: '/b.webp', width: 0, height: 600, fetchpriority: 'high' as const },
					'cid:c': { src: '/\\evil.example/c', width: 1, height: 1 },
					'cid:d': {
						src: '/d.webp',
						srcset: '/d1 0w, /d2 2x',
						sizes: '50vw',
						loading: 'eager' as const
					},
					'cid:e': '/e.webp'
				})[url]
		});
		const cover = container.querySelector('article > img')!;
		for (const name of ['srcset', 'sizes', 'width', 'height', 'loading'])
			expect(cover.hasAttribute(name), name).toBe(false);
		expect(cover.getAttribute('fetchpriority')).toBe('high');

		const img = (alt: string) => container.querySelector(`img[alt="${alt}"]`);
		expect(img('a')!.getAttribute('srcset')).toBe(
			'/cdn-cgi/image/width=1000,format=auto/a.jpg 1000w, /a-2000.webp 2000w'
		);
		expect(img('a')!.getAttribute('sizes')).toBe('100vw');
		expect([img('a')!.getAttribute('width'), img('a')!.getAttribute('height')]).toEqual([
			'800',
			'600'
		]);
		expect(img('a')!.getAttribute('loading')).toBe('lazy');
		// One dimension is none; high priority loads eagerly.
		expect(img('b')!.hasAttribute('width')).toBe(false);
		expect(img('b')!.hasAttribute('height')).toBe(false);
		expect(img('b')!.hasAttribute('loading')).toBe(false);
		expect(img('b')!.getAttribute('fetchpriority')).toBe('high');
		// A path a browser would read as another host is not loaded; its description is shown.
		expect(img('c')).toBeNull();
		await expect.element(page.getByText('c', { exact: true })).toBeVisible();
		// No valid candidate: neither srcset nor sizes.
		expect(img('d')!.hasAttribute('srcset')).toBe(false);
		expect(img('d')!.hasAttribute('sizes')).toBe(false);
		expect(img('d')!.getAttribute('loading')).toBe('eager');
		// A plain address, as before.
		expect(img('e')!.getAttribute('src')).toBe('/e.webp');
		expect(img('e')!.getAttribute('loading')).toBe('lazy');
		expect(img('e')!.hasAttribute('style')).toBe(false);
	});

	it('rejects an unsafe or empty sized cover, and follows a new one', async () => {
		const view = await render(ArticleView, { article, cover: { src: 'javascript:alert(1)' } });
		expect(view.container.querySelector('article > img')).toBeNull();
		await view.rerender({ cover: { src: '' } });
		expect(view.container.querySelector('article > img')).toBeNull();
		await view.rerender({ cover: { src: '/new.webp', width: 10, height: 5 } });
		await expect
			.poll(() => view.container.querySelector('article > img')?.getAttribute('width'))
			.toBe('10');
	});
});
