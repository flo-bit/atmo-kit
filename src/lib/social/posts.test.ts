import { describe, expect, it } from 'vitest';
import { postRecordImages } from './posts.js';

const blob = (cid: string, mimeType = 'image/webp') => ({
	$type: 'blob',
	ref: { $link: cid },
	mimeType,
	size: 10
});
const src = ({ cid }: { cid: string }) => `/pictures/${cid}`;

describe("a post record's own images", () => {
	it('become an embed with addresses the app chooses', () => {
		const embed = {
			$type: 'app.bsky.embed.images',
			images: [
				{ image: blob('bafyone'), alt: 'A hill', aspectRatio: { width: 1200, height: 630 } },
				{ image: blob('bafytwo', 'image/png'), alt: '' }
			]
		};
		expect(postRecordImages(embed, src)).toEqual({
			type: 'images',
			images: [
				{ src: '/pictures/bafyone', alt: 'A hill', width: 1200, height: 630 },
				{ src: '/pictures/bafytwo', alt: '' }
			]
		});
	});

	it('are read out of a quote with media', () => {
		const embed = {
			$type: 'app.bsky.embed.recordWithMedia',
			record: { record: { uri: 'at://x/y/z', cid: 'c' } },
			media: { $type: 'app.bsky.embed.images', images: [{ image: blob('bafyone'), alt: '' }] }
		};
		expect(postRecordImages(embed, src)?.images).toHaveLength(1);
	});

	it('leave out an image the app gives no address, and what is no image', () => {
		const embed = {
			$type: 'app.bsky.embed.images',
			images: [
				{ image: blob('bafyone'), alt: '' },
				{ image: blob('bafytwo', 'image/svg+xml'), alt: '' },
				{ image: 'bafythree', alt: '' },
				{ image: { $type: 'blob', ref: 'bafyfour', mimeType: 'image/png' }, alt: '' },
				null
			]
		};
		const shown = postRecordImages(embed, (image) =>
			image.mimeType === 'image/svg+xml' ? null : src(image)
		);
		expect(shown?.images.map((image) => image.src)).toEqual(['/pictures/bafyone']);
	});

	it('are nothing for any other embed, or an aspect ratio that is not one', () => {
		expect(postRecordImages(undefined, src)).toBeUndefined();
		expect(postRecordImages({ $type: 'app.bsky.embed.external' }, src)).toBeUndefined();
		expect(postRecordImages({ $type: 'app.bsky.embed.images', images: [] }, src)).toBeUndefined();
		const odd = {
			$type: 'app.bsky.embed.images',
			images: [{ image: blob('bafyone'), alt: 3, aspectRatio: { width: 0, height: 'x' } }]
		};
		expect(postRecordImages(odd, src)?.images).toEqual([{ src: '/pictures/bafyone', alt: '' }]);
	});
});
