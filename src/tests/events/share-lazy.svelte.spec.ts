import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { loadPostModal } from '../../lib/events/load-post-modal.js';
import ShareModal from '../../lib/events/ShareModal.svelte';
import { createAdapter, event, viewer } from './fixtures.js';
import './theme.css';

// Stands for fetching the editor: these tests count the fetches and decide how each one ends.
vi.mock('../../lib/events/load-post-modal.js', () => ({ loadPostModal: vi.fn() }));

type PostModule = Awaited<ReturnType<typeof loadPostModal>>;
let real: PostModule;

beforeEach(async () => {
	real = await import('../../lib/events/PostToBlueskyModal.svelte');
	vi.mocked(loadPostModal).mockReset();
});
afterEach(() => vi.restoreAllMocks());

const url = 'https://atmo.rsvp/p/host.example.com/e/test-event';
const props = {
	open: true,
	url,
	eventDid: event.did,
	eventRkey: event.rkey,
	eventName: event.name,
	shareText: `Join us! ${url}`,
	viewer
};
const share = page.getByRole('button', { name: 'Share to Bluesky' });
const waiting = page.getByRole('button', { name: 'Opening…' });
const post = page.getByRole('dialog', { name: 'Share to Bluesky' });
const text = page.getByRole('combobox', { name: 'Post text' });
const settled = () => new Promise((resolve) => setTimeout(resolve, 100));

function pendingFetch() {
	const { promise, resolve } = Promise.withResolvers<PostModule>();
	vi.mocked(loadPostModal).mockReturnValue(promise);
	return () => resolve(real);
}

it('does not fetch the editor while sharing is closed', async () => {
	const { rerender } = await render(ShareModal, {
		...props,
		open: false,
		adapter: createAdapter()
	});
	await settled();
	expect(loadPostModal).not.toHaveBeenCalled();

	vi.mocked(loadPostModal).mockResolvedValue(real);
	await rerender({ open: true });
	await expect.element(share).toHaveFocus();
	await expect.poll(() => vi.mocked(loadPostModal).mock.calls.length).toBe(1);
});

it.each([{ canPostToBluesky: false }, { isLoggedIn: false }])(
	'does not fetch the editor for a viewer who cannot post: %o',
	async (change) => {
		render(ShareModal, { ...props, adapter: createAdapter(), viewer: { ...viewer, ...change } });
		await expect.element(page.getByRole('link', { name: 'Share to Bluesky' })).toBeVisible();
		await settled();
		expect(loadPostModal).not.toHaveBeenCalled();
	}
);

it('opens by keyboard, ready to write, and gives the focus back', async () => {
	vi.mocked(loadPostModal).mockResolvedValue(real);
	render(ShareModal, { ...props, adapter: createAdapter() });
	await expect.element(share).toHaveFocus();
	await settled();
	await userEvent.keyboard('{Enter}');
	await expect.element(post).toBeVisible();
	await expect.element(text).toHaveTextContent('Join us!');
	await expect.poll(() => post.element().contains(document.activeElement)).toBe(true);
	expect(loadPostModal).toHaveBeenCalledTimes(1);
	await userEvent.keyboard('{Escape}');
	await expect.element(post).not.toBeInTheDocument();
	await expect.element(share).toHaveFocus();
});

it('opens once the editor arrives when the button was pressed first, keeping the focus', async () => {
	const arrive = pendingFetch();
	render(ShareModal, { ...props, adapter: createAdapter() });
	await share.click();
	await expect.element(waiting).toHaveAttribute('aria-busy', 'true');
	await expect.element(waiting).toHaveFocus();
	await waiting.click();
	arrive();
	await expect.element(post).toBeVisible();
	await expect.element(text).toHaveTextContent('Join us!');
	await expect.poll(() => post.element().contains(document.activeElement)).toBe(true);
	await userEvent.keyboard('{Escape}');
	await expect.element(post).not.toBeInTheDocument();
	await expect.element(share).toHaveFocus();
});

it('does not open the editor after sharing was closed while it was on its way', async () => {
	const arrive = pendingFetch();
	const { rerender } = await render(ShareModal, { ...props, adapter: createAdapter() });
	await share.click();
	await expect.element(waiting).toBeVisible();
	await userEvent.keyboard('{Escape}');
	await expect.element(waiting).not.toBeInTheDocument();
	arrive();
	await settled();
	await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
	await rerender({ open: false });
	await rerender({ open: true });
	await expect.element(share).toBeVisible();
	await expect.element(text).not.toBeInTheDocument();
});

it('does not open the editor when the permission is taken back on the way', async () => {
	const arrive = pendingFetch();
	const { rerender } = await render(ShareModal, { ...props, adapter: createAdapter() });
	await share.click();
	await rerender({ viewer: { ...viewer, canPostToBluesky: false } });
	arrive();
	await settled();
	await expect.element(page.getByRole('link', { name: 'Share to Bluesky' })).toBeVisible();
	await expect.element(text).not.toBeInTheDocument();
});

it('tells about a failed fetch only when asked to post, and tries again', async () => {
	// As offline, or after a deploy that removed the file.
	vi.mocked(loadPostModal).mockRejectedValue(
		new TypeError('Failed to fetch dynamically imported module')
	);
	render(ShareModal, { ...props, adapter: createAdapter() });
	await expect.element(share).toBeVisible();
	await settled();
	await expect.element(page.getByRole('alert')).not.toBeInTheDocument();

	await share.click();
	await expect
		.element(page.getByRole('alert'))
		.toHaveTextContent('Could not load the post editor.');
	await expect
		.element(page.getByRole('link', { name: 'post on Bluesky' }))
		.toHaveAttribute('href', expect.stringContaining('https://bsky.app/intent/compose?text='));
	await expect.element(share).toHaveFocus();
	await expect.element(page.getByRole('button', { name: 'Copy link' })).toBeVisible();

	vi.mocked(loadPostModal).mockResolvedValue(real);
	await share.click();
	await expect.element(post).toBeVisible();
	await expect.element(text).toHaveTextContent('Join us!');
	await expect.element(page.getByText('Could not load the post editor.')).not.toBeInTheDocument();
});

it.each([
	['after', true],
	['without', false]
])(
	'asks for nothing while offline and opens once online, %s a press offline',
	async (_name, pressOffline) => {
		const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
		vi.mocked(loadPostModal).mockResolvedValue(real);
		render(ShareModal, { ...props, adapter: createAdapter() });
		await expect.element(share).toHaveFocus();
		await settled();
		if (pressOffline) {
			await share.click();
			await expect
				.element(page.getByRole('alert'))
				.toHaveTextContent('Could not load the post editor.');
			await expect.element(share).toHaveFocus();
		}
		// Safari would remember a failed import, so none may have been started.
		expect(loadPostModal).not.toHaveBeenCalled();

		onLine.mockReturnValue(true);
		await share.click();
		await expect.element(post).toBeVisible();
		await expect.element(text).toHaveTextContent('Join us!');
		await expect.element(page.getByText('Could not load the post editor.')).not.toBeInTheDocument();
		expect(loadPostModal).toHaveBeenCalledTimes(1);
	}
);

it('opens the editor offline when it is already here', async () => {
	const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
	vi.mocked(loadPostModal).mockResolvedValue(real);
	render(ShareModal, { ...props, adapter: createAdapter() });
	await expect.poll(() => vi.mocked(loadPostModal).mock.calls.length).toBe(1);
	await settled();
	onLine.mockReturnValue(false);
	await share.click();
	await expect.element(post).toBeVisible();
	expect(loadPostModal).toHaveBeenCalledTimes(1);
});
