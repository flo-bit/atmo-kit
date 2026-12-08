import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import GroupGalleries from '../lib/groups/GroupGalleries.svelte';
import GroupGalleryEditor from '../lib/groups/GroupGalleryEditor.svelte';
import GroupTabSettings from '../lib/groups/GroupTabSettings.svelte';
import type { GroupGalleryValues } from '../lib/groups-data.js';
import '../routes/layout.css';

const dot =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const author = { did: 'did:plc:a', handle: 'ana.example.com', name: 'Ana' };

describe('GroupGalleries', () => {
	it('links each gallery, with its author and count, and says when there are none', async () => {
		const screen = render(GroupGalleries, {
			galleries: [
				{ uri: 'a', title: 'Fog', author, photoCount: 1, cover: { src: dot, alt: 'fog' } },
				{ uri: 'b', title: 'Empty', author: { did: 'did:plc:b' }, photoCount: 0 }
			],
			href: (gallery) => `/g/${gallery.uri}`
		});
		await expect.element(screen.getByRole('link', { name: 'Fog' })).toHaveAttribute('href', '/g/a');
		await expect.element(screen.getByText('Ana', { exact: true })).toBeVisible();
		await expect.element(screen.getByText('1 photo', { exact: true })).toBeVisible();
		await expect.element(screen.getByText('0 photos')).toBeVisible();
		await expect.element(screen.getByRole('img', { name: 'fog' })).toBeVisible();
		await screen.rerender({ galleries: [] });
		await expect.element(screen.getByText('No galleries yet')).toBeVisible();
	});
});

describe('GroupGalleryEditor', () => {
	const gallery = {
		title: 'Fog',
		description: 'old',
		photos: [
			{ id: 'p1', src: dot, alt: 'one' },
			{ id: 'p2', src: dot, alt: '' }
		]
	};

	it('hands over title, description and the photos in the order wanted', async () => {
		const onsave = vi.fn<(values: GroupGalleryValues) => void>();
		const screen = render(GroupGalleryEditor, { gallery, onsave });
		await userEvent.fill(screen.getByLabelText('Title'), 'Mist ');
		await userEvent.fill(screen.getByLabelText('Alt text for photo 2'), 'two');
		await userEvent.click(screen.getByRole('button', { name: 'Move photo 2 up' }));
		await userEvent.upload(
			screen.container.querySelector('input[type=file]')!,
			new File([new Uint8Array([1])], 'new.png', { type: 'image/png' })
		);
		await userEvent.click(screen.getByRole('button', { name: 'Save' }));
		expect(onsave).toHaveBeenCalledOnce();
		const values = onsave.mock.calls[0][0];
		expect(values).toMatchObject({ title: 'Mist', description: 'old' });
		expect(values.photos.slice(0, 2)).toEqual([
			{ id: 'p2', alt: 'two' },
			{ id: 'p1', alt: 'one' }
		]);
		expect(values.photos[2].file?.name).toBe('new.png');
	});

	it('needs a title and a photo, and shows why saving failed', async () => {
		const screen = render(GroupGalleryEditor, {
			gallery: { ...gallery, photos: [gallery.photos[0]] },
			onsave: () => {
				throw new Error('The server said no.');
			}
		});
		const save = screen.getByRole('button', { name: 'Save' });
		await userEvent.click(save);
		await expect.element(screen.getByRole('alert')).toHaveTextContent('The server said no.');
		await userEvent.click(screen.getByRole('button', { name: 'Remove photo 1' }));
		await expect.element(save).toBeDisabled();
	});

	it('takes no more photos than it may hold', async () => {
		const screen = render(GroupGalleryEditor, { gallery, maxPhotos: 2, onsave: () => {} });
		await expect.element(screen.getByRole('button', { name: 'Add photos' })).toBeDisabled();
	});
});

describe('GroupTabSettings', () => {
	it('offers no "anyone can read" for a tab only members ever read', async () => {
		const screen = render(GroupTabSettings, {
			settings: [{ tab: 'photos', on: true, publicRead: false }],
			membersOnly: ['photos'],
			onchange: () => {}
		});
		await expect.element(screen.getByRole('checkbox', { name: /Photos/ })).toBeChecked();
		expect(screen.container.querySelectorAll('input[type=checkbox], [role=checkbox]')).toHaveLength(
			1
		);
	});
});
