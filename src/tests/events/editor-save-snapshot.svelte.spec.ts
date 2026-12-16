import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import EventEditor from '../../lib/events/EventEditor.svelte';
import { createAdapter, event, viewer } from './fixtures.js';
import VisibilityFixture from './VisibilityFixture.svelte';
import './theme.css';

const title = () => page.getByRole('textbox', { name: 'Event name', exact: true });
const publish = () => page.getByRole('button', { name: 'Publish Event', exact: true });

/** Holds the cover upload until `release` is called, as a slow connection would. */
function pauseUpload(adapter: ReturnType<typeof createAdapter>) {
	const upload = adapter.uploadBlob.getMockImplementation()!;
	const gate = Promise.withResolvers<void>();
	adapter.uploadBlob.mockImplementationOnce(async () => {
		await gate.promise;
		return upload();
	});
	return gate.resolve;
}

describe('a save in the editor', () => {
	it('writes the form as it was submitted, whatever is edited while the cover uploads', async () => {
		const adapter = createAdapter();
		const release = pauseUpload(adapter);
		// Dinner, 18:00 to 20:00 UTC, Public, with the default cover.
		render(VisibilityFixture, { adapter, viewer });
		await publish().click();
		await expect.poll(() => adapter.uploadBlob.mock.calls.length).toBe(1);

		await title().fill('Supper');
		await page.getByRole('radio', { name: 'Unlisted', exact: true }).click();
		await page.getByRole('radio', { name: 'Virtual', exact: true }).click();
		await page.getByRole('button', { name: 'Remove thumbnail', exact: true }).click();
		await expect.element(title()).toHaveTextContent('Supper');
		await expect
			.element(page.getByRole('status', { name: 'Chosen visibility' }))
			.toHaveTextContent('unlisted');

		release();
		await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
		const { record } = adapter.putRecord.mock.calls[0][0];
		expect(record).toMatchObject({
			name: 'Dinner',
			mode: 'community.lexicon.calendar.event#inperson',
			preferences: { showInDiscovery: true }
		});
		expect(record.media).toHaveLength(1);
		// The edits stay in the form for the next save.
		await expect.element(title()).toHaveTextContent('Supper');
	});

	it('writes the form as it is then when a failed save is tried again', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const adapter = createAdapter();
		adapter.putRecord.mockRejectedValueOnce(new Error('offline'));
		render(EventEditor, {
			eventData: event,
			actorDid: event.did,
			rkey: event.rkey,
			adapter,
			viewer
		});
		const save = page.getByRole('button', { name: 'Save Changes', exact: true });
		await expect.element(title()).toHaveTextContent(event.name);
		await save.click();
		await expect.element(page.getByRole('alert')).toBeVisible();

		await title().fill('Second try');
		await save.click();
		await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(2);
		expect(adapter.putRecord.mock.calls[0][0].record.name).toBe(event.name);
		expect(adapter.putRecord.mock.calls[1][0].record.name).toBe('Second try');
		expect(page.getByRole('alert').query()).toBeNull();
		expect(adapter.onSaved).toHaveBeenCalledTimes(1);
		vi.restoreAllMocks();
	});

	it('keeps what a refreshed record gained when only the title is edited', async () => {
		const adapter = createAdapter();
		const props = { actorDid: event.did, rkey: event.rkey, adapter, viewer };
		// Opened with no cover and no location.
		const screen = render(EventEditor, { ...props, eventData: event });
		await expect.element(title()).toHaveTextContent(event.name);

		// Someone else gives the event a cover and a place, and the page loads the record again.
		const media = [
			{ role: 'header', content: { $type: 'blob' as const, ref: { $link: 'added-header' } } },
			{ role: 'thumbnail', content: { $type: 'blob' as const, ref: { $link: 'added-cover' } } }
		];
		const locations = [
			{
				$type: 'community.lexicon.location.address',
				name: 'The old library',
				street: 'Main St 1',
				locality: 'Berlin',
				postalCode: '10115',
				country: 'DE'
			},
			{ $type: 'community.lexicon.location.geo', latitude: '52.53', longitude: '13.38' }
		];
		const uris = [{ uri: 'https://example.com/tickets', name: 'Tickets' }];
		await screen.rerender({ ...props, eventData: { ...event, media, locations, uris } });

		await title().fill('Only the title');
		await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
		await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
		const { record } = adapter.putRecord.mock.calls[0][0];
		expect(record).toMatchObject({ name: 'Only the title', media, locations, uris });
		expect(record.description).toBe(event.description);
		expect(adapter.uploadBlob).not.toHaveBeenCalled();
	});

	it('still writes a field the host changed over a refreshed record', async () => {
		const adapter = createAdapter();
		const props = { actorDid: event.did, rkey: event.rkey, adapter, viewer };
		const cover = { role: 'thumbnail', content: { $type: 'blob' as const, ref: { $link: 'c' } } };
		const first = { ...event, media: [cover] };
		const screen = render(EventEditor, { ...props, eventData: first });
		await expect
			.element(page.getByRole('img', { name: 'Thumbnail preview', exact: true }))
			.toBeVisible();
		await page.getByRole('button', { name: 'Remove thumbnail', exact: true }).click();
		await screen.rerender({ ...props, eventData: { ...first, name: 'Renamed elsewhere' } });
		await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
		await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
		const { record } = adapter.putRecord.mock.calls[0][0];
		expect(record).not.toHaveProperty('media');
		expect(record.name).toBe('Renamed elsewhere');
	});

	it('saves no description once the host clears it', async () => {
		const adapter = createAdapter();
		render(EventEditor, {
			eventData: { ...event, description: 'Bring #snacks', facets: [] },
			actorDid: event.did,
			rkey: event.rkey,
			adapter,
			viewer
		});
		const description = page.getByRole('textbox', { name: 'Event description' });
		await expect.element(description).toHaveTextContent('Bring #snacks');
		await description.fill('');
		await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
		await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
		const { record } = adapter.putRecord.mock.calls[0][0];
		expect(record).not.toHaveProperty('description');
		expect(record).not.toHaveProperty('facets');
		expect(record.name).toBe(event.name);
	});

	describe('against a record that became Unlisted while the editor was open', () => {
		const refreshed = {
			...event,
			description: 'The address is 1 Main St.',
			uris: [{ uri: 'https://example.com/door-code', name: 'Door code' }],
			preferences: { showInDiscovery: false }
		};
		async function openThenRefresh() {
			const adapter = createAdapter();
			const props = { actorDid: event.did, rkey: event.rkey, adapter, viewer };
			const screen = render(EventEditor, { ...props, eventData: event });
			await expect.element(title()).toHaveTextContent(event.name);
			await expect
				.element(page.getByRole('radio', { name: 'Public', exact: true }))
				.toHaveAttribute('aria-checked', 'true');
			await screen.rerender({ ...props, eventData: refreshed });
			return adapter;
		}
		async function saved(adapter: ReturnType<typeof createAdapter>) {
			await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
			await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
			return adapter.putRecord.mock.calls[0][0].record;
		}

		it('stays Unlisted, with its new description and links, when only the title is edited', async () => {
			const adapter = await openThenRefresh();
			await title().fill('Only the title');
			expect(await saved(adapter)).toMatchObject({
				name: 'Only the title',
				description: refreshed.description,
				uris: refreshed.uris,
				preferences: { showInDiscovery: false }
			});
		});

		it('stays Unlisted when the host switches away from Public and back', async () => {
			const adapter = await openThenRefresh();
			await page.getByRole('radio', { name: 'Unlisted', exact: true }).click();
			await page.getByRole('radio', { name: 'Public', exact: true }).click();
			await title().fill('Only the title');
			// Back on the Public it loaded with, the form has no visibility change to write.
			expect((await saved(adapter)).preferences).toEqual({ showInDiscovery: false });
		});

		it("is saved with the host's choice when they switch visibility", async () => {
			const adapter = await openThenRefresh();
			await page.getByRole('radio', { name: 'Unlisted', exact: true }).click();
			expect((await saved(adapter)).preferences).toEqual({ showInDiscovery: false });
		});
	});

	it("writes the host's switch to Public over a record that is Unlisted", async () => {
		const adapter = createAdapter();
		render(EventEditor, {
			eventData: { ...event, preferences: { showInDiscovery: false } },
			actorDid: event.did,
			rkey: event.rkey,
			adapter,
			viewer
		});
		await expect
			.element(page.getByRole('radio', { name: 'Unlisted', exact: true }))
			.toHaveAttribute('aria-checked', 'true');
		await page.getByRole('radio', { name: 'Public', exact: true }).click();
		await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
		await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
		expect(adapter.putRecord.mock.calls[0][0].record.preferences).toEqual({
			showInDiscovery: true
		});
	});
});
