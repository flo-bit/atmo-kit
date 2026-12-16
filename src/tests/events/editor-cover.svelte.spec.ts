import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import EventEditor from '../../lib/events/EventEditor.svelte';
import { createAdapter, event, viewer } from './fixtures.js';
import './theme.css';

afterEach(() => vi.restoreAllMocks());

const preview = () => page.getByRole('img', { name: 'Thumbnail preview', exact: true });
const remove = () => page.getByRole('button', { name: 'Remove thumbnail', exact: true });
const svg = (width: number) =>
	new File(
		[
			`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="20"><rect width="${width}" height="20" /></svg>`
		],
		'cover.svg',
		{ type: 'image/svg+xml' }
	);
const media = [
	{ role: 'header', content: { $type: 'blob' as const, ref: { $link: 'test-header' } } },
	{ role: 'thumbnail', content: { $type: 'blob' as const, ref: { $link: 'test-thumbnail' } } }
];

function editor(props: { eventData?: typeof event | null; thumbnailFile?: File } = {}) {
	const adapter = createAdapter();
	const screen = render(EventEditor, {
		eventData: props.eventData ?? null,
		actorDid: event.did,
		rkey: event.rkey,
		adapter,
		viewer,
		prefill: {
			name: 'A quiet dinner',
			startsAt: '2099-10-24T18:30:00.000Z',
			thumbnailFile: props.thumbnailFile
		}
	});
	return { adapter, screen };
}

async function pickPreset(name: string) {
	await page.getByRole('button', { name: 'Change thumbnail' }).click();
	await page.getByRole('button', { name: `Use ${name} preset thumbnail`, exact: true }).click();
}

async function saved(adapter: ReturnType<typeof createAdapter>, button: string) {
	await page.getByRole('button', { name: button, exact: true }).click();
	await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
	return adapter.putRecord.mock.calls[0][0].record as { media?: Array<Record<string, unknown>> };
}

describe("the editor's cover", () => {
	it('shows a picked image from an object URL, and lets it go when the cover changes', async () => {
		const created = vi.spyOn(URL, 'createObjectURL');
		const revoked = vi.spyOn(URL, 'revokeObjectURL');
		const { screen } = editor({ thumbnailFile: svg(10) });
		await expect.element(preview()).toHaveAttribute('src', expect.stringMatching(/^blob:/));
		const first = preview().element().getAttribute('src')!;
		expect(created).toHaveBeenCalledTimes(1);

		await pickPreset('gradient');
		await expect.element(preview()).not.toBeInTheDocument();
		expect(revoked).toHaveBeenCalledWith(first);

		const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
		const files = new DataTransfer();
		files.items.add(svg(30));
		input.files = files.files;
		input.dispatchEvent(new Event('change', { bubbles: true }));
		await expect.element(preview()).toHaveAttribute('src', expect.stringMatching(/^blob:/));
		const second = preview().element().getAttribute('src')!;
		expect(second).not.toBe(first);

		screen.unmount();
		expect(revoked).toHaveBeenCalledWith(second);
		expect(revoked).toHaveBeenCalledTimes(created.mock.calls.length);
	});

	it('keeps the cover an event has, and its other media, when it is left alone', async () => {
		const { adapter } = editor({ eventData: { ...event, media } });
		await expect
			.element(preview())
			.toHaveAttribute('src', expect.stringContaining('test-thumbnail'));
		expect((await saved(adapter, 'Save Changes')).media).toEqual(media);
		expect(adapter.uploadBlob).not.toHaveBeenCalled();
	});

	it('takes the cover away, and only the cover, when it is removed', async () => {
		const { adapter } = editor({ eventData: { ...event, media } });
		await expect.element(preview()).toBeVisible();
		await remove().click();
		await expect.element(preview()).not.toBeInTheDocument();
		expect(remove().query()).toBeNull();
		expect((await saved(adapter, 'Save Changes')).media).toEqual([media[0]]);
		expect(adapter.uploadBlob).not.toHaveBeenCalled();
	});

	it('uploads a picked preset in place of the cover an event has', async () => {
		const { adapter } = editor({ eventData: { ...event, media } });
		await expect.element(preview()).toBeVisible();
		await pickPreset('gradient');
		const record = await saved(adapter, 'Save Changes');
		expect(adapter.uploadBlob).toHaveBeenCalledTimes(1);
		expect(record.media).toEqual([
			media[0],
			expect.objectContaining({
				role: 'thumbnail',
				content: expect.objectContaining({ ref: { $link: 'test-blob' } })
			})
		]);
	});

	it('gives a new event its default cover, and none once it is removed', async () => {
		const first = editor();
		expect((await saved(first.adapter, 'Publish Event')).media).toHaveLength(1);
		first.screen.unmount();

		const { adapter } = editor();
		await remove().click();
		expect(await saved(adapter, 'Publish Event')).not.toHaveProperty('media');
		expect(adapter.uploadBlob).not.toHaveBeenCalled();
	});
});
