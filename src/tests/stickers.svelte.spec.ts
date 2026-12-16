import { expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import {
	StickerPicker,
	type StickerOption,
	type StickerProvider,
	type StickerQuery
} from '../lib/stickers.js';

const star: StickerOption = {
	uri: 'at://did:plc:abcdefghijklmnopqrstuvwx/blue.moji.collection.item/star',
	cid: 'bafyrei' + 'a'.repeat(52),
	name: 'Star',
	alt: 'Yellow star',
	previewUrl: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg"/%3E',
	sticker: { cid: 'bafkrei' + 'a'.repeat(52), mimeType: 'image/webp', width: 512 },
	inline: { cid: 'bafkrei' + 'b'.repeat(51) + 'a', mimeType: 'image/png', width: 128 }
};
const heart = { ...star, uri: star.uri + '2', name: 'Heart', alt: '', sticker: undefined };
const button = (name: string) => page.getByRole('button', { name, exact: true });

it('offers local upload without a catalog and no controls without either adapter', async () => {
	const onupload = vi.fn();
	const { rerender } = await render(StickerPicker, { onupload, onselect: vi.fn() });
	await button('Upload sticker').click();
	expect(onupload).toHaveBeenCalledOnce();
	await expect.element(page.getByRole('searchbox')).not.toBeInTheDocument();
	await rerender({ onupload: undefined });
	await expect.element(page.getByRole('status')).toHaveTextContent('No stickers available.');
});

it('selects by keyboard, omits the preview and skips noncanonical or unusable references', async () => {
	const onselect = vi.fn();
	const items = [
		{ ...star, uri: 'at://example.test/blue.moji.collection.item/star' },
		{ ...star, uri: star.uri.replace('collection.item', 'packs.pack') },
		{ ...star, cid: 'bad' },
		{ ...star, sticker: undefined, inline: undefined },
		star,
		heart
	];
	await render(StickerPicker, {
		onselect,
		sources: ['explore'],
		provider: async () => ({ items })
	});
	await expect.element(button('Yellow star')).toBeVisible();
	expect(page.getByRole('button').all()).toHaveLength(2);
	(button('Yellow star').element() as HTMLButtonElement).focus();
	await userEvent.keyboard('{Enter}');
	expect(onselect).toHaveBeenCalledWith({
		uri: star.uri,
		cid: star.cid,
		name: star.name,
		alt: star.alt,
		sticker: star.sticker,
		inline: star.inline,
		rendition: star.sticker
	});
	expect(onselect.mock.calls[0][0].rendition).toBe(star.sticker);
	await button('Heart').click();
	expect(onselect.mock.calls[1][0].rendition).toBe(heart.inline);
});

it('retains existing stickers on page failure, retries the cursor and deduplicates results', async () => {
	const provider = vi
		.fn<StickerProvider>()
		.mockResolvedValueOnce({ items: [star], cursor: 'next' })
		.mockRejectedValueOnce(new Error())
		.mockResolvedValueOnce({ items: [star, heart] });
	await render(StickerPicker, { provider, onselect: vi.fn() });
	await button('Load more').click();
	await expect.element(button('Yellow star')).toBeVisible();
	(button('Retry').element() as HTMLButtonElement).focus();
	await userEvent.keyboard('{Enter}');
	await expect.element(button('Heart')).toHaveFocus();
	await expect.element(button('Load more')).not.toBeInTheDocument();
	expect(button('Yellow star').all()).toHaveLength(1);
	expect(provider.mock.calls.map(([r]) => r.cursor)).toEqual([undefined, 'next', 'next']);
});

it('drops account-specific results when the provider or allowed sources change', async () => {
	const provider = vi.fn<StickerProvider>().mockResolvedValue({ items: [star] });
	const { rerender } = await render(StickerPicker, { provider, onselect: vi.fn() });
	await expect.element(button('Yellow star')).toBeVisible();
	const replacement = vi.fn<StickerProvider>().mockResolvedValue({ items: [] });
	await rerender({ provider: replacement });
	await expect.element(page.getByRole('status')).toHaveTextContent('No stickers yet.');
	await expect.element(button('Yellow star')).not.toBeInTheDocument();
	await rerender({ sources: ['explore'] });
	expect(replacement.mock.calls.at(-1)?.[0].source).toBe('explore');
	await rerender({ sources: [] });
	expect(replacement).toHaveBeenCalledTimes(2);
	await expect.element(page.getByRole('searchbox')).not.toBeInTheDocument();
});

it('aborts stale requests on source changes, search and unmount even for a slow provider', async () => {
	const pending = Promise.withResolvers<{ items: StickerOption[] }>();
	const requests: StickerQuery[] = [];
	const provider: StickerProvider = async (request) => {
		requests.push(request);
		return request.source === 'saved' ? pending.promise : { items: request.query ? [] : [heart] };
	};
	const { unmount } = await render(StickerPicker, { provider, onselect: vi.fn() });
	await expect.element(page.getByRole('status')).toHaveTextContent('Loading stickers');
	await button('Created').click();
	await expect.element(button('Heart')).toBeVisible();
	expect(requests[0].signal.aborted).toBe(true);
	pending.resolve({ items: [star] });
	await pending.promise;
	await expect.element(button('Yellow star')).not.toBeInTheDocument();
	await page.getByRole('searchbox').fill('  missing ');
	await expect.element(page.getByRole('status')).toHaveTextContent('No matching stickers.');
	expect(requests[1].signal.aborted).toBe(true);
	expect(requests[2]).toMatchObject({ source: 'created', query: 'missing' });
	await unmount();
	expect(requests[2].signal.aborted).toBe(true);
});
