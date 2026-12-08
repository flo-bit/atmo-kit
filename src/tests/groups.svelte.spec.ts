import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Fixture from './GroupTabSettingsFixture.svelte';
import GroupAvatar from '../lib/groups/GroupAvatar.svelte';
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
