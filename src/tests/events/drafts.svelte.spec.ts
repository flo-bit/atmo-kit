import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import EventEditor from '../../lib/events/EventEditor.svelte';
import { EVENT_DRAFT_PREFIX } from '../../lib/events/editor/draft.js';
import { createAdapter, event, viewer } from './fixtures.js';
import './theme.css';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

const title = () => page.getByRole('textbox', { name: 'Event name', exact: true });
const about = () => page.getByRole('textbox', { name: 'Event description', exact: true });
const titleText = () => title().element().textContent?.trim();
const offerLine = () => page.getByText(/Unsaved changes found/);
const restore = () => page.getByRole('button', { name: 'Restore', exact: true });
const discard = () => page.getByRole('button', { name: 'Discard', exact: true });
const radio = (name: string) => page.getByRole('radio', { name, exact: true });
const notice = () => page.getByText('Unsaved changes restored.');
const stale = () => page.getByText('The event has changed since.');
const replaces = () => page.getByText('Restore replaces your current changes.');
const save = () => page.getByRole('button', { name: 'Save Changes', exact: true });
const publish = () => page.getByRole('button', { name: 'Publish Event', exact: true });
const wait = (ms = 200) => new Promise((done) => setTimeout(done, ms));

const draftKeys = () =>
	Object.keys(localStorage).filter((key) => key.startsWith(EVENT_DRAFT_PREFIX));
const stored = () => draftKeys().map((key) => JSON.parse(localStorage.getItem(key)!));
const all = ['public', 'unlisted', 'private'] as const;

const account = viewer.did!;
const editKey = `${account}:${event.uri}`;
const newKey = `${account}:new`;

type Props = Partial<import('svelte').ComponentProps<typeof EventEditor>>;
function open(props: Props = {}) {
	const adapter = createAdapter();
	const screen = render(EventEditor, {
		eventData: event,
		actorDid: event.did,
		rkey: event.rkey,
		adapter,
		viewer,
		draftKey: editKey,
		...props
	});
	return { adapter, screen };
}
const openNew = (props: Props = {}) =>
	open({ eventData: null, rkey: 'new-event', draftKey: newKey, ...props });

describe('local drafts in the event editor', () => {
	it('keeps nothing without a draftKey', async () => {
		const { screen } = open({ draftKey: undefined });
		await title().fill('Not kept');
		await wait();
		expect(draftKeys()).toEqual([]);
		await screen.unmount();
		open({ draftKey: undefined });
		await expect.element(title()).toHaveTextContent(event.name);
		expect(notice().query()).toBeNull();
	});

	it('stores nothing until the form is changed', async () => {
		open();
		await expect.element(title()).toHaveTextContent(event.name);
		await wait();
		expect(draftKeys()).toEqual([]);
		expect(notice().query()).toBeNull();
	});

	it('restores an edit of an existing event, and discards it back to the saved values', async () => {
		const first = open();
		await title().fill('A louder dinner');
		await about().fill('Now with a band.');
		await expect
			.poll(() => stored()[0]?.patch)
			.toEqual({ name: 'A louder dinner', description: 'Now with a band.' });
		expect(stored()[0].audience).toBe('public');
		await first.screen.unmount();

		open();
		await expect.element(notice()).toBeVisible();
		expect(stale().query()).toBeNull();
		await expect.element(title()).toHaveTextContent('A louder dinner');
		await expect.element(about()).toHaveTextContent('Now with a band.');

		await discard().click();
		await expect.element(title()).toHaveTextContent(event.name);
		await expect.element(about()).toHaveTextContent(event.description!);
		expect(notice().query()).toBeNull();
		await expect.poll(draftKeys).toEqual([]);
	});

	it('removes the draft when the form is typed back to what it was', async () => {
		open();
		await title().fill('Changed');
		await expect.poll(() => draftKeys().length).toBe(1);
		await title().fill(event.name);
		await expect.poll(draftKeys).toEqual([]);
	});

	it('flags a stale draft, and keeps what changed elsewhere in fields it did not touch', async () => {
		const first = open();
		await about().fill('My unsaved words.');
		await expect.poll(() => draftKeys().length).toBe(1);
		await first.screen.unmount();

		const { adapter } = open({ eventData: { ...event, name: 'Renamed elsewhere' } });
		await expect.element(notice()).toBeVisible();
		await expect.element(stale()).toBeVisible();
		await expect.element(title()).toHaveTextContent('Renamed elsewhere');
		await expect.element(about()).toHaveTextContent('My unsaved words.');
		await save().click();
		await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
		const { record } = adapter.putRecord.mock.calls[0][0];
		expect(record).toMatchObject({ name: 'Renamed elsewhere', description: 'My unsaved words.' });
	});

	it('notices that the cover was replaced since', async () => {
		const blob = (link: string) => ({ $type: 'blob' as const, ref: { $link: link } });
		const withCover = (link: string) => ({
			...event,
			media: [{ role: 'thumbnail', content: blob(link) }]
		});
		const mediaUrl = () => 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=';
		const first = open({ eventData: withCover('one'), mediaUrl });
		await page.getByRole('button', { name: 'Remove thumbnail', exact: true }).click();
		await expect.poll(() => stored()[0]?.patch.cover).toEqual({ kind: 'none' });
		await first.screen.unmount();

		const second = open({ eventData: withCover('one'), mediaUrl });
		await expect.element(notice()).toBeVisible();
		expect(stale().query()).toBeNull();
		await second.screen.unmount();

		open({ eventData: withCover('two'), mediaUrl });
		await expect.element(stale()).toBeVisible();
	});

	it('clears the draft after a save, and keeps it after a failed one', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { adapter } = open();
		adapter.putRecord.mockRejectedValueOnce(new Error('offline'));
		await title().fill('A louder dinner');
		await expect.poll(() => draftKeys().length).toBe(1);
		await save().click();
		await expect.element(page.getByRole('alert')).toBeVisible();
		expect(stored()[0].patch.name).toBe('A louder dinner');

		await save().click();
		await expect.poll(() => adapter.onSaved.mock.calls.length).toBe(1);
		expect(draftKeys()).toEqual([]);
		// The form staying open after the save writes no draft of what was just saved.
		await wait();
		expect(draftKeys()).toEqual([]);
		// An edit after the save is unsaved again.
		await title().fill('Louder still');
		await expect.poll(() => stored()[0]?.patch.name).toBe('Louder still');
	});

	it('clears the draft after a delete', async () => {
		const { adapter } = open();
		await title().fill('A louder dinner');
		await expect.poll(() => draftKeys().length).toBe(1);
		await page.getByRole('button', { name: 'Delete event', exact: true }).click();
		await page.getByRole('button', { name: 'Delete', exact: true }).click();
		await expect.poll(() => adapter.onDeleted.mock.calls.length).toBe(1);
		expect(draftKeys()).toEqual([]);
	});

	it('restores a new event with its times, timezone, location and links', async () => {
		const prefill = {
			name: 'Garden party',
			startsAt: '2099-06-01T16:00:00.000Z',
			endsAt: '2099-06-01T19:00:00.000Z',
			timezone: 'Asia/Tokyo',
			location: { locality: 'Kyoto', country: 'JP' },
			links: [{ uri: 'https://example.com/tickets', name: 'Tickets' }],
			additionalData: { source: 'https://example.com/import' }
		};
		const first = openNew({ prefill });
		await about().fill('Bring snacks.');
		await radio('Hybrid').click();
		await expect.poll(() => stored()[0]?.patch.description).toBe('Bring snacks.');
		expect(stored()[0].patch).toMatchObject({
			name: 'Garden party',
			startsAt: '2099-06-02T01:00',
			endsAt: '2099-06-02T04:00',
			timezone: 'Asia/Tokyo',
			mode: 'hybrid',
			location: { locality: 'Kyoto', country: 'JP' },
			links: prefill.links
		});
		expect(stored()[0].additionalData).toEqual(prefill.additionalData);
		await first.screen.unmount();

		// After a reload the import is gone from the page, and the draft brings all of it back.
		const { adapter } = openNew({ rkey: 'another-key' });
		await expect.element(notice()).toBeVisible();
		await expect.element(title()).toHaveTextContent('Garden party');
		await expect.element(radio('Hybrid')).toHaveAttribute('aria-checked', 'true');
		await expect.element(page.getByText('Kyoto')).toBeVisible();
		await publish().click();
		await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
		const { record } = adapter.putRecord.mock.calls[0][0];
		expect(record).toMatchObject({
			startsAt: '2099-06-01T16:00:00.000Z',
			endsAt: '2099-06-01T19:00:00.000Z',
			timezone: 'Asia/Tokyo',
			uris: prefill.links,
			additionalData: prefill.additionalData
		});
		expect(draftKeys()).toEqual([]);
	});

	it('keeps drafts apart by key', async () => {
		const write = async (props: Props, name: string) => {
			const { screen } = openNew(props);
			await title().fill(name);
			await expect.poll(() => stored().some((draft) => draft.patch.name === name)).toBe(true);
			await screen.unmount();
		};
		// The page names the account behind a group, not the group: two members stay apart.
		const group = { ...viewer, did: 'did:plc:group' };
		await write({ viewer: group, draftKey: 'did:plc:alice:group:did:plc:group:new' }, 'Alice');
		await write({ viewer: group, draftKey: 'did:plc:bob:group:did:plc:group:new' }, 'Bob');
		expect(draftKeys().length).toBe(2);

		openNew({ viewer: group, draftKey: 'did:plc:alice:group:did:plc:group:new' });
		await expect.element(title()).toHaveTextContent('Alice');
		expect(page.getByText('Bob').query()).toBeNull();
	});

	it('shows an import rather than an older draft, and replaces it once the import is edited', async () => {
		const first = openNew();
		await title().fill('Older draft');
		await expect.poll(() => draftKeys().length).toBe(1);
		await first.screen.unmount();

		const prefill = { name: 'Imported meetup', startsAt: '2099-10-24T18:30:00.000Z' };
		const second = openNew({ prefill });
		await expect.element(title()).toHaveTextContent('Imported meetup');
		expect(notice().query()).toBeNull();
		expect(offerLine().query()).toBeNull();
		await wait();
		expect(stored()[0].patch.name).toBe('Older draft');
		await about().fill('From elsewhere.');
		await expect.poll(() => stored()[0]?.patch.name).toBe('Imported meetup');
		expect(draftKeys().length).toBe(1);
		await second.screen.unmount();

		// Published untouched, an import leaves an older draft where it is.
		localStorage.clear();
		const third = openNew();
		await title().fill('Older draft');
		await expect.poll(() => draftKeys().length).toBe(1);
		await third.screen.unmount();
		const { adapter } = openNew({ prefill });
		await publish().click();
		await expect.poll(() => adapter.onSaved.mock.calls.length).toBe(1);
		expect(stored()[0].patch.name).toBe('Older draft');
	});

	it('asks for a picked cover image again, and stores no file', async () => {
		const created = vi.spyOn(URL, 'createObjectURL');
		const cover = new File(
			['<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>'],
			'cover.svg',
			{ type: 'image/svg+xml' }
		);
		const first = openNew({ prefill: { name: 'With a cover', thumbnailFile: cover } });
		await title().fill('With a cover image');
		await expect.poll(() => stored()[0]?.patch.cover).toEqual({ kind: 'file' });
		const raw = JSON.stringify({ ...localStorage });
		expect(raw).not.toContain('cover.svg');
		for (const url of created.mock.results) expect(raw).not.toContain(String(url.value));
		await first.screen.unmount();

		openNew();
		await expect.element(page.getByText('Add the cover image again.')).toBeVisible();
		await expect.element(title()).toHaveTextContent('With a cover image');
	});

	it('ignores a draft it cannot read, and works without storage', async () => {
		localStorage.setItem(`${EVENT_DRAFT_PREFIX}${editKey}`, '{broken');
		const first = open();
		await expect.element(title()).toHaveTextContent(event.name);
		expect(notice().query()).toBeNull();
		await first.screen.unmount();

		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new DOMException('full', 'QuotaExceededError');
		});
		const { adapter } = open();
		await title().fill('Still works');
		await save().click();
		await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
		expect(adapter.putRecord.mock.calls[0][0].record.name).toBe('Still works');
	});

	it('restores a draft with dates that are not dates without its dates', async () => {
		const first = open();
		await title().fill('A louder dinner');
		await expect.poll(() => draftKeys().length).toBe(1);
		const key = draftKeys()[0];
		const draft = JSON.parse(localStorage.getItem(key)!);
		Object.assign(draft.patch, {
			startsAt: '2099-13-45T99:99',
			endsAt: '2099-02-30T10:00',
			timezone: 'UTC'
		});
		localStorage.setItem(key, JSON.stringify(draft));
		await first.screen.unmount();

		const { adapter } = open();
		await expect.element(title()).toHaveTextContent('A louder dinner');
		await save().click();
		await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
		expect(adapter.putRecord.mock.calls[0][0].record.startsAt).toBe('2099-10-24T18:30:00.000Z');
	});

	it('stores the visibility it was written under, also the default', async () => {
		openNew({ visibility: 'private', visibilityOptions: all });
		await title().fill('Secret dinner');
		await expect.poll(() => stored()[0]?.audience).toBe('private');
		expect(stored()[0].patch).toEqual({ name: 'Secret dinner' });
	});

	it('keeps one draft per event across visibility changes', async () => {
		openNew({ visibilityOptions: all });
		await title().fill('Dinner');
		await radio('Unlisted').click();
		await expect.poll(() => stored()[0]?.audience).toBe('unlisted');
		await radio('Private').click();
		await expect.poll(() => stored()[0]?.audience).toBe('private');
		expect(draftKeys().length).toBe(1);
	});

	it('offers a private draft on a public form, and restores it only when asked and confirmed', async () => {
		const first = openNew({ visibility: 'private', visibilityOptions: all });
		await title().fill('Secret dinner');
		await about().fill('Secret words.');
		await expect.poll(() => stored()[0]?.patch.description).toBe('Secret words.');
		const before = localStorage.getItem(draftKeys()[0]);
		await first.screen.unmount();

		let answer: (ok: boolean) => void = () => {};
		const asked: string[] = [];
		const confirmVisibility = (next: string) => {
			asked.push(next);
			return new Promise<boolean>((done) => (answer = done));
		};
		openNew({ visibilityOptions: all, confirmVisibility });
		await expect.element(offerLine()).toHaveTextContent('Unsaved changes found, set to Private.');
		expect(asked).toEqual([]);
		expect(titleText()).toBe('');
		expect(page.getByText('Secret words.').query()).toBeNull();
		expect(replaces().query()).toBeNull();

		// Typing instead of answering: the offer stays and nothing is written or merged.
		await title().fill('Something public');
		await expect.element(replaces()).toBeVisible();
		await wait();
		expect(localStorage.getItem(draftKeys()[0])).toBe(before);
		await expect.element(offerLine()).toBeVisible();

		// Declined: the form and the offer stay as they were.
		await restore().click();
		await expect.poll(() => asked).toEqual(['private']);
		answer(false);
		await wait(100);
		await expect.element(offerLine()).toBeVisible();
		await expect.element(title()).toHaveTextContent('Something public');
		await expect.element(radio('Public')).toHaveAttribute('aria-checked', 'true');
		expect(localStorage.getItem(draftKeys()[0])).toBe(before);

		// Confirmed: private, then the draft on the loaded values, and drafts work again.
		await restore().click();
		await expect.poll(() => asked).toEqual(['private', 'private']);
		answer(true);
		await expect.element(notice()).toBeVisible();
		expect(offerLine().query()).toBeNull();
		await expect.element(title()).toHaveTextContent('Secret dinner');
		await expect.element(about()).toHaveTextContent('Secret words.');
		await expect.element(radio('Private')).toHaveAttribute('aria-checked', 'true');
		expect(page.getByText('Something public').query()).toBeNull();
		await title().fill('Secret supper');
		await expect.poll(() => stored()[0]?.patch.name).toBe('Secret supper');
		expect(stored()[0].audience).toBe('private');
	});

	it('does not turn a private form public for a public draft, and discards it', async () => {
		const first = openNew({ visibilityOptions: all });
		await title().fill('Typed before going private');
		await expect.poll(() => stored()[0]?.audience).toBe('public');
		await first.screen.unmount();

		const { adapter } = openNew({ visibilityOptions: all, visibility: 'private' });
		await expect.element(offerLine()).toHaveTextContent('Unsaved changes found, set to Public.');
		await expect.element(radio('Private')).toHaveAttribute('aria-checked', 'true');
		expect(titleText()).toBe('');
		expect(adapter.putRecord).not.toHaveBeenCalled();

		await discard().click();
		await expect.poll(draftKeys).toEqual([]);
		await expect.element(radio('Private')).toHaveAttribute('aria-checked', 'true');
		await title().fill('Private now');
		await expect.poll(() => stored()[0]?.patch).toEqual({ name: 'Private now' });
		expect(stored()[0].audience).toBe('private');
	});

	it('does not list an event again for a draft from when it was public', async () => {
		const first = open();
		await about().fill('Only the words changed.');
		await expect.poll(() => stored()[0]?.audience).toBe('public');
		await first.screen.unmount();

		const unlisted = { ...event, preferences: { showInDiscovery: false } };
		const { adapter } = open({ eventData: unlisted });
		await expect.element(offerLine()).toHaveTextContent('Unsaved changes found, set to Public.');
		await expect.element(radio('Unlisted')).toHaveAttribute('aria-checked', 'true');
		await expect.element(about()).toHaveTextContent(event.description!);
		await save().click();
		await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
		const record = adapter.putRecord.mock.calls[0][0].record as {
			preferences?: { showInDiscovery?: boolean };
		};
		expect(record.preferences?.showInDiscovery).toBe(false);
		// The save was of this form, so the offered draft is still there.
		expect(stored()[0].patch.description).toBe('Only the words changed.');
	});

	it('only lets a draft be discarded where its visibility is not offered or unavailable', async () => {
		const first = openNew({ visibility: 'private', visibilityOptions: all });
		await title().fill('Secret dinner');
		await expect.poll(() => draftKeys().length).toBe(1);
		await first.screen.unmount();

		const second = openNew();
		await expect.element(offerLine()).toBeVisible();
		expect(restore().query()).toBeNull();
		await second.screen.unmount();

		openNew({
			visibilityOptions: ['public', 'unlisted', { value: 'private', unavailable: 'Not here.' }]
		});
		await expect.element(offerLine()).toBeVisible();
		expect(restore().query()).toBeNull();
		expect(titleText()).toBe('');
		await discard().click();
		await expect.poll(draftKeys).toEqual([]);
	});

	it('does not remove a newer draft another tab wrote', async () => {
		const first = open();
		await title().fill('This tab');
		await expect.poll(() => draftKeys().length).toBe(1);
		const key = draftKeys()[0];
		// Another tab writes a newer draft of the same event.
		const other = { ...stored()[0], rev: 'other-tab', patch: { name: 'Other tab' } };
		localStorage.setItem(key, JSON.stringify(other));
		// Undoing here would remove this tab's draft, but the stored one is not this tab's.
		await title().fill(event.name);
		await wait();
		expect(stored()[0].patch.name).toBe('Other tab');
		await first.screen.unmount();
	});

	it('stops touching drafts when the page changes the key', async () => {
		const { screen } = open();
		await title().fill('Under the first key');
		await expect.poll(() => draftKeys().length).toBe(1);
		await screen.rerender({ draftKey: `${account}:other` });
		await title().fill('After the key changed');
		await wait();
		expect(draftKeys().length).toBe(1);
		expect(stored()[0].patch.name).toBe('Under the first key');
	});

	it('asks before the page is left with changes no draft holds', async () => {
		const leave = () => {
			const unload = new Event('beforeunload', { cancelable: true });
			window.dispatchEvent(unload);
			return unload.defaultPrevented;
		};
		const first = open({ draftKey: undefined });
		await expect.element(title()).toHaveTextContent(event.name);
		expect(leave()).toBe(false);
		await title().fill('Not stored');
		await expect.poll(leave).toBe(true);
		await first.screen.unmount();

		const second = open();
		await title().fill('Stored');
		await expect.poll(() => draftKeys().length).toBe(1);
		expect(leave()).toBe(false);
		await second.screen.unmount();

		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new DOMException('denied', 'SecurityError');
		});
		open();
		await title().fill('Storage refused');
		await expect.poll(leave).toBe(true);
	});

	it('has no link in the form that leaves the page in the same tab', async () => {
		const { screen } = open();
		await expect.element(title()).toHaveTextContent(event.name);
		const links = [...screen.container.querySelectorAll('form a[href]')];
		expect(links.filter((link) => link.getAttribute('target') !== '_blank')).toEqual([]);
		expect(page.getByText(/appear under a/).query()).toBeNull();
		// The description's placeholder still mentions hashtags.
		await about().fill('');
		await expect
			.poll(() =>
				screen.container.querySelector('[data-placeholder]')?.getAttribute('data-placeholder')
			)
			.toContain('#hashtags');
	});

	describe('while a save is on its way', () => {
		const svg = () =>
			new File(['<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>'], 'c.svg', {
				type: 'image/svg+xml'
			});

		it('takes no edits, through the upload, the write and onSaved, and none from a dialog', async () => {
			const { adapter, screen } = openNew({
				prefill: {
					name: 'With a cover',
					startsAt: '2099-10-24T18:30:00.000Z',
					thumbnailFile: svg()
				}
			});
			const blob = { $type: 'blob' as const, ref: { $link: 'b' }, mimeType: 'image/png', size: 1 };
			let uploaded: (ref: typeof blob) => void = () => {};
			let written: (result: { uri: string }) => void = () => {};
			let navigated: () => void = () => {};
			adapter.uploadBlob.mockImplementationOnce(() => new Promise((done) => (uploaded = done)));
			adapter.putRecord.mockImplementationOnce(() => new Promise((done) => (written = done)));
			adapter.notifyUpdate.mockImplementationOnce(
				() => new Promise<void>((done) => (navigated = done))
			);
			await title().fill('Submitted title');
			// A dialog opened before the save, as a theme or location dialog would be.
			await page
				.getByRole('button', { name: /Minimal|Theme/ })
				.first()
				.click();
			const form = screen.container.querySelector('form')!;
			const untouchable = async () => {
				expect(form.inert).toBe(true);
				expect(form.getAttribute('aria-busy')).toBe('true');
				await expect(title().click({ timeout: 300 })).rejects.toThrow();
				(title().element() as HTMLElement).focus();
				await userEvent.keyboard('typed during the save');
				expect(titleText()).toBe('Submitted title');
			};
			// Submitting while the dialog is open, by the form itself.
			form.requestSubmit();
			await expect.poll(() => adapter.uploadBlob.mock.calls.length).toBe(1);
			await untouchable();
			// A portalled control, still open, changes nothing either.
			const swatch = document.querySelector<HTMLButtonElement>(
				'[role=dialog] button[aria-pressed=false]'
			);
			swatch?.click();
			uploaded(blob);
			await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
			await untouchable();
			written({ uri: event.uri });
			await expect.poll(() => adapter.notifyUpdate.mock.calls.length).toBe(1);
			await untouchable();
			navigated();
			await expect.poll(() => adapter.onSaved.mock.calls.length).toBe(1);
			expect(form.inert).toBe(false);
			expect(adapter.putRecord.mock.calls[0][0].record.theme).toEqual(
				expect.objectContaining({ accentColor: 'pink' })
			);
			await wait();
			expect(draftKeys()).toEqual([]);
		});

		it('takes edits again after a failed save, with the draft intact', async () => {
			vi.spyOn(console, 'error').mockImplementation(() => {});
			const { adapter, screen } = open();
			let fail: (e: Error) => void = () => {};
			adapter.putRecord.mockImplementationOnce(() => new Promise((_, no) => (fail = no)));
			await title().fill('A louder dinner');
			await save().click();
			await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
			expect(screen.container.querySelector('form')!.inert).toBe(true);
			fail(new Error('offline'));
			await expect.element(page.getByRole('alert')).toBeVisible();
			expect(screen.container.querySelector('form')!.inert).toBe(false);
			expect(stored()[0].patch.name).toBe('A louder dinner');
			await title().fill('An even louder dinner');
			await expect.poll(() => stored()[0]?.patch.name).toBe('An even louder dinner');
		});

		it('continues from what was saved when the page stays: undo is to it, not to before', async () => {
			const { adapter } = open();
			await title().fill('Saved B');
			await save().click();
			await expect.poll(() => adapter.onSaved.mock.calls.length).toBe(1);
			await wait();
			expect(draftKeys()).toEqual([]);
			// Typing the old name again is a change against what was saved.
			await title().fill(event.name);
			await expect.poll(() => stored()[0]?.patch).toEqual({ name: event.name });
			// Back to what was saved: nothing is unsaved.
			await title().fill('Saved B');
			await expect.poll(draftKeys).toEqual([]);
			// A second save writes only what changed since the first.
			await about().fill('Second words.');
			await save().click();
			await expect.poll(() => adapter.onSaved.mock.calls.length).toBe(2);
			expect(adapter.putRecord.mock.calls[1][0].record).toMatchObject({
				name: 'Saved B',
				description: 'Second words.'
			});
			await wait();
			expect(draftKeys()).toEqual([]);
		});

		it('keeps the opt-out editor open while it saves', async () => {
			const { adapter, screen } = open({ draftKey: undefined });
			let written: (result: { uri: string }) => void = () => {};
			adapter.putRecord.mockImplementationOnce(() => new Promise((done) => (written = done)));
			await save().click();
			await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
			expect(screen.container.querySelector('form')!.inert).toBe(false);
			await title().fill('Typed after');
			written({ uri: event.uri });
			await expect.poll(() => adapter.onSaved.mock.calls.length).toBe(1);
			expect(adapter.putRecord.mock.calls[0][0].record.name).toBe(event.name);
		});
	});

	describe('a restore waiting on the page', () => {
		const offerPublicOnPrivate = async (props: Props = {}) => {
			const first = openNew({ visibilityOptions: all });
			await title().fill('Public draft');
			await expect.poll(() => stored()[0]?.audience).toBe('public');
			const before = localStorage.getItem(draftKeys()[0]);
			await first.screen.unmount();
			let answer: (ok: boolean) => void = () => {};
			const confirmVisibility = vi.fn(() => new Promise<boolean>((done) => (answer = done)));
			const opened = openNew({
				visibilityOptions: all,
				visibility: 'private',
				confirmVisibility,
				...props
			});
			await expect.element(offerLine()).toBeVisible();
			return { ...opened, before, answer: (ok: boolean) => answer(ok), confirmVisibility };
		};

		it('takes no edits while the page asks, and a late yes after Discard changes nothing', async () => {
			const { screen, answer, adapter } = await offerPublicOnPrivate();
			await title().fill('Private work');
			await restore().click();
			const form = screen.container.querySelector('form')!;
			await expect.poll(() => form.inert).toBe(true);
			// The offer's own buttons are in the form, so Discard can't be pressed now either; the
			// page cancelling its dialog is the way out. A Discard from a script still has to be safe.
			(discard().element() as HTMLButtonElement).click();
			answer(true);
			await wait(100);
			await expect.element(radio('Private')).toHaveAttribute('aria-checked', 'true');
			await expect.element(title()).toHaveTextContent('Private work');
			// Whatever is stored, it is not the private work under Public.
			for (const draft of stored())
				expect(draft.audience === 'public' && draft.patch.name === 'Private work').toBe(false);
			expect(adapter.putRecord).not.toHaveBeenCalled();
		});

		it('ignores a yes for a choice that was taken away meanwhile', async () => {
			const { screen, answer } = await offerPublicOnPrivate();
			await restore().click();
			await screen.rerender({
				visibilityOptions: [{ value: 'public', unavailable: 'Not now.' }, 'unlisted', 'private']
			});
			answer(true);
			await wait(100);
			await expect.element(radio('Private')).toHaveAttribute('aria-checked', 'true');
			expect(titleText()).toBe('');
			expect(page.getByText('Public draft').query()).toBeNull();
		});

		it('ignores a yes once the page set another visibility itself', async () => {
			const { screen, answer } = await offerPublicOnPrivate();
			await restore().click();
			await screen.rerender({ visibility: 'unlisted' });
			answer(true);
			await wait(100);
			await expect.element(radio('Unlisted')).toHaveAttribute('aria-checked', 'true');
			expect(titleText()).toBe('');
		});

		it('ignores a yes once the key changed', async () => {
			const { screen, answer, before } = await offerPublicOnPrivate();
			await restore().click();
			await screen.rerender({ draftKey: `${account}:elsewhere` });
			answer(true);
			await wait(100);
			await expect.element(radio('Private')).toHaveAttribute('aria-checked', 'true');
			expect(titleText()).toBe('');
			expect(localStorage.getItem(draftKeys()[0])).toBe(before);
		});

		it('lets a later switch choice supersede an earlier one still being asked', async () => {
			const answers: Array<(ok: boolean) => void> = [];
			const confirmVisibility = () => new Promise<boolean>((done) => answers.push(done));
			openNew({ visibilityOptions: all, confirmVisibility });
			await radio('Private').click();
			await radio('Unlisted').click();
			answers[1](true);
			await expect.element(radio('Unlisted')).toHaveAttribute('aria-checked', 'true');
			answers[0](true);
			await wait(100);
			await expect.element(radio('Unlisted')).toHaveAttribute('aria-checked', 'true');
		});
	});

	describe('other tabs and storage', () => {
		it('does not remove a newer draft another tab wrote when the event is deleted', async () => {
			const { adapter } = open();
			await title().fill('This tab');
			await expect.poll(() => draftKeys().length).toBe(1);
			const key = draftKeys()[0];
			localStorage.setItem(
				key,
				JSON.stringify({ ...stored()[0], rev: 'other-tab', patch: { name: 'Other tab' } })
			);
			await page.getByRole('button', { name: 'Delete event', exact: true }).click();
			await page.getByRole('button', { name: 'Delete', exact: true }).click();
			await expect.poll(() => adapter.onDeleted.mock.calls.length).toBe(1);
			expect(stored()[0].patch.name).toBe('Other tab');
		});

		it('removes nothing after the key changed, not even its own draft', async () => {
			const { screen } = open();
			await title().fill('Under the first key');
			await expect.poll(() => draftKeys().length).toBe(1);
			await screen.rerender({ draftKey: `${account}:other` });
			// Typed back to what it loaded, which would remove the draft while attached.
			await title().fill(event.name);
			await wait();
			expect(stored()[0]?.patch.name).toBe('Under the first key');
		});

		it('asks before leaving when its stored draft was cleared or replaced', async () => {
			const leave = () => {
				const unload = new Event('beforeunload', { cancelable: true });
				window.dispatchEvent(unload);
				return unload.defaultPrevented;
			};
			open();
			await title().fill('Stored');
			await expect.poll(() => draftKeys().length).toBe(1);
			expect(leave()).toBe(false);
			const key = draftKeys()[0];
			const mine = localStorage.getItem(key)!;
			localStorage.clear();
			expect(leave()).toBe(true);
			localStorage.setItem(key, JSON.stringify({ ...JSON.parse(mine), rev: 'other-tab' }));
			expect(leave()).toBe(true);
			localStorage.setItem(key, mine);
			expect(leave()).toBe(false);
		});
	});

	describe('a restored import undone', () => {
		const prefill = {
			name: 'Secret meetup',
			additionalData: { source: 'https://example.com/secret', rsvpPolicy: 'invite-only' }
		};

		it('drops the import extras from the draft and from the saved record', async () => {
			const options = { visibilityOptions: all, visibility: 'private' as const };
			const first = openNew({ ...options, prefill });
			await about().fill('Edited import.');
			await expect.poll(() => stored()[0]?.additionalData).toEqual(prefill.additionalData);
			await first.screen.unmount();

			const { adapter } = openNew(options);
			await expect.element(title()).toHaveTextContent('Secret meetup');
			// Undone by hand, back to a blank form.
			await title().fill('');
			await about().fill('');
			await expect.poll(draftKeys).toEqual([]);
			await radio('Public').click();
			await title().fill('Something else');
			await expect.poll(() => stored()[0]?.patch.name).toBe('Something else');
			expect(stored()[0].additionalData).toBeUndefined();
			expect(stored()[0].base).toBeNull();
			await publish().click();
			await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
			expect(adapter.putRecord.mock.calls[0][0].record.additionalData).toBeUndefined();
		});

		it("keeps a prefill's extras without drafts, as before", async () => {
			const { adapter } = openNew({ draftKey: undefined, prefill });
			await title().fill('');
			await title().fill('Something else');
			await publish().click();
			await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
			expect(adapter.putRecord.mock.calls[0][0].record.additionalData).toEqual(
				prefill.additionalData
			);
		});
	});

	describe('saving again after a save', () => {
		it('resurrects nothing a save took out', async () => {
			const full = {
				...event,
				uris: [{ uri: 'https://example.com/tickets', name: 'Tickets' }],
				locations: [
					{ $type: 'community.lexicon.location.address', locality: 'Berlin', country: 'DE' }
				]
			};
			const { adapter } = open({ eventData: full });
			await about().fill('');
			await page.getByRole('button', { name: /^Remove Tickets/ }).click();
			await page.getByRole('button', { name: /Remove location/i }).click();
			await save().click();
			await expect.poll(() => adapter.onSaved.mock.calls.length).toBe(1);
			const first = adapter.putRecord.mock.calls[0][0].record;
			expect(first.description).toBeUndefined();
			expect(first.uris).toBeUndefined();
			expect(first.locations).toBeUndefined();

			await title().fill('Only the title');
			await save().click();
			await expect.poll(() => adapter.onSaved.mock.calls.length).toBe(2);
			const second = adapter.putRecord.mock.calls[1][0].record;
			expect(second.name).toBe('Only the title');
			expect(second.description).toBeUndefined();
			expect(second.facets).toBeUndefined();
			expect(second.uris).toBeUndefined();
			expect(second.locations).toBeUndefined();
		});

		it('saves over newer data the page passed while a save was on its way', async () => {
			const { adapter, screen } = open();
			let written: (result: { uri: string }) => void = () => {};
			adapter.putRecord.mockImplementationOnce(() => new Promise((done) => (written = done)));
			await title().fill('First save');
			await save().click();
			await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
			// Refreshed elsewhere meanwhile: new words, and unlisted.
			await screen.rerender({
				eventData: {
					...event,
					name: 'First save',
					description: 'Fresh words from elsewhere.',
					preferences: { showInDiscovery: false }
				}
			});
			written({ uri: event.uri });
			await expect.poll(() => adapter.onSaved.mock.calls.length).toBe(1);

			await title().fill('Second save');
			await save().click();
			await expect.poll(() => adapter.onSaved.mock.calls.length).toBe(2);
			const record = adapter.putRecord.mock.calls[1][0].record as Record<string, unknown> & {
				preferences?: { showInDiscovery?: boolean };
			};
			expect(record.name).toBe('Second save');
			expect(record.description).toBe('Fresh words from elsewhere.');
			expect(record.preferences?.showInDiscovery).toBe(false);
		});
	});

	it('ignores a yes once the page hid the switch', async () => {
		const first = openNew({ visibility: 'private', visibilityOptions: all });
		await title().fill('Private work');
		await expect.poll(() => stored()[0]?.audience).toBe('private');
		await first.screen.unmount();

		let answer: (ok: boolean) => void = () => {};
		const confirmVisibility = () => new Promise<boolean>((done) => (answer = done));
		const { adapter, screen } = openNew({ visibilityOptions: all, confirmVisibility });
		await expect.element(offerLine()).toBeVisible();
		await restore().click();
		// The page swaps to a fixed public adapter, with the same options.
		const fixed = { ...adapter, features: { ...adapter.features, visibility: false } };
		await screen.rerender({ adapter: fixed });
		answer(true);
		await wait(100);
		expect(page.getByText('Private work').query()).toBeNull();
		expect(titleText()).toBe('');
		await title().fill('Public title');
		await publish().click();
		await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
		expect(adapter.putRecord.mock.calls[0][0].record.name).toBe('Public title');
		expect(JSON.stringify(adapter.putRecord.mock.calls[0][0].record)).not.toContain('Private work');
	});

	it('saves the prefill extras the page passes at the time without drafts', async () => {
		const { adapter, screen } = openNew({
			draftKey: undefined,
			prefill: { name: 'Imported', additionalData: { source: 'first' } }
		});
		await screen.rerender({ prefill: { name: 'Imported', additionalData: { source: 'second' } } });
		await publish().click();
		await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
		expect(adapter.putRecord.mock.calls[0][0].record.additionalData).toEqual({ source: 'second' });
	});
});
