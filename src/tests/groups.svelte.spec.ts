import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Fixture from './GroupTabSettingsFixture.svelte';
import GroupAvatar from '../lib/groups/GroupAvatar.svelte';
import { compressImage } from '../lib/events/atproto-helpers.js';
import GroupTabSettings from '../lib/groups/GroupTabSettings.svelte';
import type { GroupTabSetting } from '../lib/groups-data.js';
import '../routes/layout.css';

const dot =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

describe('GroupTabSettings', () => {
	const settings: GroupTabSetting[] = [
		{ tab: 'posts', on: true, publicRead: false },
		{ tab: 'events', on: false, publicRead: false }
	];

	it('shows the settings it was given, not a change the app turned down', async () => {
		const onchange = vi.fn();
		const screen = render(GroupTabSettings, { settings, onchange });
		const posts = screen.getByRole('checkbox', { name: 'Posts' });
		await userEvent.click(posts);
		expect(onchange).toHaveBeenCalledWith({ tab: 'posts', on: false, publicRead: false });
		await expect.element(posts).toBeChecked();
	});

	it('follows the settings once the app passes them', async () => {
		const screen = render(GroupTabSettings, { settings, onchange: () => {} });
		const posts = screen.getByRole('checkbox', { name: 'Posts' });
		await userEvent.click(posts);
		await screen.rerender({ settings: [{ ...settings[0], on: false }, settings[1]] });
		await expect.element(posts).not.toBeChecked();
		await screen.rerender({ settings });
		await expect.element(posts).toBeChecked();
		await expect
			.element(screen.getByRole('checkbox', { name: /Anyone can read/ }))
			.not.toBeChecked();
	});

	it('changes at once when the app takes the change at once', async () => {
		const screen = render(Fixture);
		const posts = screen.getByRole('checkbox', { name: 'Posts' });
		await userEvent.click(posts);
		await expect.element(posts).toBeChecked();
		await userEvent.click(screen.getByRole('checkbox', { name: /Anyone can read/ }));
		await expect.element(screen.getByRole('checkbox', { name: /Anyone can read/ })).toBeChecked();
		const forum = screen.getByRole('checkbox', { name: 'Forum' });
		await userEvent.click(forum);
		await expect.element(forum).toBeChecked();
		expect(screen.getByRole('checkbox', { name: /Anyone can read/ }).elements()).toHaveLength(1);
	});

	it('gives forum and chat only an on/off switch: their categories and channels set who reads', async () => {
		const onchange = vi.fn();
		const screen = render(GroupTabSettings, {
			settings: [
				{ tab: 'posts', on: true, publicRead: false },
				{ tab: 'forum', on: true, publicRead: false },
				{ tab: 'chat', on: true, publicRead: false }
			],
			onchange
		});
		expect(screen.getByRole('checkbox', { name: /Anyone can read/ }).elements()).toHaveLength(1);
		await expect
			.element(screen.getByRole('checkbox', { name: 'Forum' }))
			.toHaveAccessibleDescription(/Each category sets who reads it/);
		await expect
			.element(screen.getByRole('checkbox', { name: 'Chat' }))
			.toHaveAccessibleDescription(/Each channel sets who reads it/);
		await expect.element(screen.getByText(/members only/i)).not.toBeInTheDocument();
		await userEvent.click(screen.getByRole('checkbox', { name: 'Chat' }));
		expect(onchange).toHaveBeenCalledWith({ tab: 'chat', on: false, publicRead: false });
	});
});

describe('GroupAvatar', () => {
	it('shows a new picture after one that failed to load', async () => {
		const screen = render(GroupAvatar, { name: 'Walkers', src: 'data:image/png;base64,AAAA' });
		await expect.element(screen.getByRole('img', { name: 'Walkers' })).not.toHaveAttribute('src');
		await screen.rerender({ src: dot });
		await expect.element(screen.getByRole('img', { name: 'Walkers' })).toHaveAttribute('src', dot);
	});
});

describe('compressImage', () => {
	const png = () =>
		fetch(dot)
			.then((response) => response.blob())
			.then((blob) => new File([blob], 'dot.png', { type: 'image/png' }));

	it('returns a small file as it is', async () => {
		const file = await png();
		expect((await compressImage(file)).blob).toBe(file);
		expect((await compressImage(file, undefined, undefined, ['image/png'])).blob).toBe(file);
	});

	it('re-encodes a small file of a type the server does not take', async () => {
		const { blob, aspectRatio } = await compressImage(await png(), undefined, undefined, [
			'image/webp'
		]);
		expect(blob.type).toBe('image/webp');
		expect(aspectRatio).toEqual({ width: 1, height: 1 });
	});
});
