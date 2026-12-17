import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import EventEditor from '../../lib/events/EventEditor.svelte';
import { EVENT_DRAFT_PREFIX } from '../../lib/events/editor/draft.js';
import type { EventEditorPrefill } from '../../lib/events/editor/types.js';
import { defaultStart } from '../../lib/events/editor/values.js';
import { datetimeLocalToISO } from '../../lib/events/date-format.js';
import { createAdapter, event, viewer } from './fixtures.js';
import { placeCaret } from '../editor-helpers.js';
import './theme.css';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

const title = () => page.getByRole('textbox', { name: 'Event name', exact: true });
const about = () => page.getByRole('textbox', { name: 'Event description', exact: true });
const radio = (name: string) => page.getByRole('radio', { name, exact: true });
const publish = () => page.getByRole('button', { name: 'Publish Event', exact: true });
const discard = () => page.getByRole('button', { name: 'Discard', exact: true });
const offerLine = () => page.getByText(/Unsaved changes found/);
const wait = (ms = 200) => new Promise((done) => setTimeout(done, ms));

const draftKeys = () =>
	Object.keys(localStorage).filter((key) => key.startsWith(EVENT_DRAFT_PREFIX));
const stored = () => draftKeys().map((key) => JSON.parse(localStorage.getItem(key)!));
const all = ['public', 'unlisted', 'private'] as const;
const newKey = `${viewer.did}:new`;

const svg = () =>
	new File(['<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>'], 'c.svg', {
		type: 'image/svg+xml'
	});

const full: EventEditorPrefill = {
	name: 'Imported meetup',
	description: 'From **elsewhere**.',
	startsAt: '2099-06-01T16:00:00.000Z',
	endsAt: '2099-06-01T19:00:00.000Z',
	timezone: 'Asia/Tokyo',
	mode: 'hybrid',
	location: { locality: 'Kyoto', country: 'JP' },
	links: [{ uri: 'https://example.com/tickets', name: 'Tickets' }],
	additionalData: { source: 'https://example.com/a', rsvpMode: 'external' }
};

type Props = Partial<import('svelte').ComponentProps<typeof EventEditor>>;
type Api = { getImportState(): string; importEvent(p: EventEditorPrefill, r?: boolean): boolean };

function openNew(props: Props = {}) {
	const adapter = createAdapter();
	const screen = render(EventEditor, {
		eventData: null,
		actorDid: event.did,
		rkey: 'new-event',
		adapter,
		viewer,
		draftKey: newKey,
		...props
	});
	const api = screen.component as unknown as Api;
	return { adapter, screen, api, state: () => api.getImportState() };
}

async function published(adapter: ReturnType<typeof createAdapter>) {
	await publish().click();
	await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(1);
	return adapter.putRecord.mock.calls[0][0].record as Record<string, unknown>;
}

describe('importing into a new event editor', () => {
	it('fills an untouched form without asking, and shows all of it', async () => {
		const { api, state, adapter } = openNew();
		await expect.poll(state).toBe('empty');
		expect(api.importEvent(full)).toBe(true);
		await expect.element(title()).toHaveTextContent('Imported meetup');
		await expect.element(about()).toHaveTextContent('From elsewhere.');
		await expect.element(radio('Hybrid')).toHaveAttribute('aria-checked', 'true');
		await expect.element(page.getByText('Kyoto')).toBeVisible();
		await expect.element(page.getByText('Tickets')).toBeVisible();
		// Stored at once, before any further edit.
		await expect.poll(() => stored()[0]?.patch.name).toBe('Imported meetup');
		expect(stored()[0].additionalData).toEqual(full.additionalData);
		expect(state()).toBe('replace');

		const record = await published(adapter);
		expect(record).toMatchObject({
			name: 'Imported meetup',
			startsAt: '2099-06-01T16:00:00.000Z',
			endsAt: '2099-06-01T19:00:00.000Z',
			timezone: 'Asia/Tokyo',
			uris: full.links,
			additionalData: full.additionalData
		});
		expect(draftKeys()).toEqual([]);
		// Published: nothing is imported into it any more.
		expect(state()).toBe('blocked');
		expect(api.importEvent(full, true)).toBe(false);
	});

	it('refuses to replace typed work unless allowed, and is empty again once it is undone', async () => {
		const { api, state } = openNew();
		await expect.poll(state).toBe('empty');
		await title().fill('My own words');
		await expect.poll(state).toBe('replace');
		expect(api.importEvent(full)).toBe(false);
		await wait();
		await expect.element(title()).toHaveTextContent('My own words');
		expect(stored()[0].patch.name).toBe('My own words');

		await title().fill('');
		await expect.poll(state).toBe('empty');
		await expect.poll(draftKeys).toEqual([]);

		// A change that is not text is work too.
		await radio('Virtual').click();
		await expect.poll(state).toBe('replace');
		expect(api.importEvent({ name: 'Imported' }, true)).toBe(true);
		await expect.element(title()).toHaveTextContent('Imported');
		await expect.element(radio('In Person')).toHaveAttribute('aria-checked', 'true');
	});

	it('replaces an earlier import whole, clearing what the new one leaves out', async () => {
		const { api, adapter } = openNew();
		await expect.poll(() => api.getImportState()).toBe('empty');
		expect(api.importEvent({ ...full, thumbnailFile: svg() })).toBe(true);
		await expect.element(page.getByText('Kyoto')).toBeVisible();
		await expect
			.element(page.getByRole('img', { name: 'Thumbnail preview', exact: true }))
			.toBeVisible();
		expect(api.getImportState()).toBe('replace');
		expect(api.importEvent({ name: 'Second import' })).toBe(false);

		expect(
			api.importEvent({ name: 'Second import', additionalData: { source: 'second' } }, true)
		).toBe(true);
		await expect.element(title()).toHaveTextContent('Second import');
		await expect.element(about()).toHaveTextContent('');
		expect(page.getByText('Kyoto').query()).toBeNull();
		expect(page.getByText('Tickets').query()).toBeNull();
		await expect.element(radio('In Person')).toHaveAttribute('aria-checked', 'true');
		await expect
			.element(page.getByRole('img', { name: 'Thumbnail preview', exact: true }))
			.not.toBeInTheDocument();
		await expect.poll(() => stored()[0]?.patch.name).toBe('Second import');
		expect(stored()[0].patch).not.toHaveProperty('location');
		expect(stored()[0].patch).not.toHaveProperty('cover');
		expect(stored()[0].additionalData).toEqual({ source: 'second' });

		const record = await published(adapter);
		expect(record.name).toBe('Second import');
		expect(record.description).toBeUndefined();
		expect(record.uris).toBeUndefined();
		expect(record.locations).toBeUndefined();
		expect(record.timezone).not.toBe('Asia/Tokyo');
		expect(record.additionalData).toEqual({ source: 'second' });
	});

	it('keeps a private visibility and the switch as they are', async () => {
		const { api, adapter } = openNew({ visibility: 'private', visibilityOptions: all });
		await expect.poll(() => api.getImportState()).toBe('empty');
		expect(api.importEvent(full)).toBe(true);
		await expect.element(radio('Private')).toHaveAttribute('aria-checked', 'true');
		await expect.poll(() => stored()[0]?.audience).toBe('private');
		const record = await published(adapter);
		expect(record.name).toBe('Imported meetup');
		await expect.element(radio('Private')).toHaveAttribute('aria-checked', 'true');
	});

	it('treats a restored draft as work, and does not bring it back after an import', async () => {
		const first = openNew();
		await title().fill('Older draft');
		await about().fill('Old words.');
		await expect.poll(() => stored()[0]?.patch.description).toBe('Old words.');
		await first.screen.unmount();

		const second = openNew();
		await expect.element(title()).toHaveTextContent('Older draft');
		await expect.poll(second.state).toBe('replace');
		expect(second.api.importEvent({ name: 'Fresh import' })).toBe(false);
		expect(second.api.importEvent({ name: 'Fresh import' }, true)).toBe(true);
		await expect.element(title()).toHaveTextContent('Fresh import');
		await expect.element(about()).toHaveTextContent('');
		await expect.element(page.getByText('Unsaved changes restored.')).not.toBeInTheDocument();
		await expect.poll(() => stored()[0]?.patch).toEqual({ name: 'Fresh import' });
		await second.screen.unmount();

		// A reload brings back the import, and nothing of the older draft.
		const third = openNew();
		await expect.element(title()).toHaveTextContent('Fresh import');
		await expect.element(about()).toHaveTextContent('');
		// Discard goes back to a blank new event, not to the older draft.
		await discard().click();
		await expect.element(title()).toHaveTextContent('');
		await expect.poll(draftKeys).toEqual([]);
		await expect.poll(third.state).toBe('empty');
	});

	it('treats an offered draft as work, and replaces it on import', async () => {
		const first = openNew({ visibility: 'private', visibilityOptions: all });
		await title().fill('Secret draft');
		await expect.poll(() => stored()[0]?.audience).toBe('private');
		await first.screen.unmount();

		const { api, state } = openNew({ visibilityOptions: all });
		await expect.element(offerLine()).toBeVisible();
		await expect.poll(state).toBe('replace');
		expect(api.importEvent(full)).toBe(false);
		expect(stored()[0].patch.name).toBe('Secret draft');

		expect(api.importEvent(full, true)).toBe(true);
		await expect.element(offerLine()).not.toBeInTheDocument();
		await expect.element(radio('Public')).toHaveAttribute('aria-checked', 'true');
		await expect.poll(() => stored()[0]?.patch.name).toBe('Imported meetup');
		expect(stored()[0].audience).toBe('public');
		expect(JSON.stringify(stored())).not.toContain('Secret draft');
	});

	it('treats a prefill as an earlier import, and replaces its extras', async () => {
		const { api, adapter } = openNew({
			prefill: { name: 'From the prefill', additionalData: { source: 'prefill' } }
		});
		await expect.element(title()).toHaveTextContent('From the prefill');
		await expect.poll(() => api.getImportState()).toBe('replace');
		expect(api.importEvent({ name: 'Replaced' })).toBe(false);
		expect(api.importEvent({ name: 'Replaced' }, true)).toBe(true);
		await expect.element(title()).toHaveTextContent('Replaced');
		await expect.poll(() => stored()[0]?.patch.name).toBe('Replaced');
		expect(stored()[0].additionalData).toBeUndefined();
		const record = await published(adapter);
		expect(record.additionalData).toBeUndefined();
	});

	it('is an edit of a blank event: undone, the draft and its extras go', async () => {
		const { api, state, adapter } = openNew();
		await expect.poll(state).toBe('empty');
		api.importEvent({ name: 'Imported', additionalData: { source: 'x' } });
		await expect.poll(() => stored()[0]?.additionalData).toEqual({ source: 'x' });
		await title().fill('');
		await expect.poll(draftKeys).toEqual([]);
		await expect.poll(state).toBe('empty');
		await title().fill('Typed instead');
		await expect.poll(() => stored()[0]?.patch).toEqual({ name: 'Typed instead' });
		expect(stored()[0].additionalData).toBeUndefined();
		expect((await published(adapter)).additionalData).toBeUndefined();
	});

	it("saves an import's extras without drafts, and drops them when it is undone", async () => {
		const first = openNew({ draftKey: undefined });
		await expect.poll(first.state).toBe('empty');
		expect(first.api.importEvent({ name: 'Imported', additionalData: { source: 'x' } })).toBe(true);
		await expect.element(title()).toHaveTextContent('Imported');
		expect(draftKeys()).toEqual([]);
		expect((await published(first.adapter)).additionalData).toEqual({ source: 'x' });
		await first.screen.unmount();

		const second = openNew({ draftKey: undefined });
		await expect.poll(second.state).toBe('empty');
		second.api.importEvent({ name: 'Imported', additionalData: { source: 'x' } });
		await title().fill('');
		await expect.poll(second.state).toBe('empty');
		await title().fill('Typed instead');
		expect((await published(second.adapter)).additionalData).toBeUndefined();
	});

	it('stores no picked image, and asks for a restored one again', async () => {
		const first = openNew();
		await expect.poll(first.state).toBe('empty');
		first.api.importEvent({ name: 'With a cover', thumbnailFile: svg() });
		await expect.poll(() => stored()[0]?.patch.cover).toEqual({ kind: 'file' });
		expect(JSON.stringify({ ...localStorage })).not.toContain('c.svg');
		await first.screen.unmount();

		const second = openNew();
		await expect.element(page.getByText('Add the cover image again.')).toBeVisible();
		await expect.poll(second.state).toBe('replace');
		expect(second.api.importEvent({ name: 'Plain' }, true)).toBe(true);
		await expect.element(page.getByText('Add the cover image again.')).not.toBeInTheDocument();
		await expect.poll(() => stored()[0]?.patch).toEqual({ name: 'Plain' });
	});

	it('puts back the default theme and the opening dates for fields left out', async () => {
		const first = openNew();
		await expect.poll(first.state).toBe('empty');
		const startLabel = () =>
			page
				.getByRole('button', { name: /^Start date:/ })
				.element()
				.getAttribute('aria-label');
		const opening = startLabel();
		first.api.importEvent(full);
		await expect.poll(() => stored()[0]?.patch.timezone).toBe('Asia/Tokyo');
		// A theme from a restored draft, as if picked.
		const key = draftKeys()[0];
		const draft = JSON.parse(localStorage.getItem(key)!);
		draft.patch.theme = { name: 'minimal', accentColor: 'purple', baseColor: 'mist' };
		localStorage.setItem(key, JSON.stringify(draft));
		await first.screen.unmount();

		const { api, adapter } = openNew();
		await expect.element(title()).toHaveTextContent('Imported meetup');
		expect(api.importEvent({ name: 'Only a name' }, true)).toBe(true);
		await expect.element(title()).toHaveTextContent('Only a name');
		await expect.poll(startLabel).toBe(opening);
		const record = await published(adapter);
		expect(record.theme).toMatchObject({ accentColor: 'pink' });
		expect(record.mode).toBe('community.lexicon.calendar.event#inperson');
		expect(record.timezone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
	});

	it('is blocked for an existing event, while saving, while asking, and once detached', async () => {
		const existing = render(EventEditor, {
			eventData: event,
			actorDid: event.did,
			rkey: event.rkey,
			adapter: createAdapter(),
			viewer
		});
		const api = existing.component as unknown as Api;
		await wait();
		expect(api.getImportState()).toBe('blocked');
		expect(api.importEvent(full, true)).toBe(false);
		await expect.element(title()).toHaveTextContent(event.name);
		await existing.unmount();

		// Saving.
		const saving = openNew();
		await title().fill('Being saved');
		let written: (result: { uri: string }) => void = () => {};
		saving.adapter.putRecord.mockImplementationOnce(() => new Promise((done) => (written = done)));
		await publish().click();
		await expect.poll(() => saving.adapter.putRecord.mock.calls.length).toBe(1);
		expect(saving.state()).toBe('blocked');
		expect(saving.api.importEvent(full, true)).toBe(false);
		written({ uri: event.uri });
		await expect.poll(() => saving.adapter.onSaved.mock.calls.length).toBe(1);
		expect(saving.state()).toBe('blocked');
		await saving.screen.unmount();

		// Asking the page about a visibility.
		let answer: (ok: boolean) => void = () => {};
		const asking = openNew({
			visibilityOptions: all,
			confirmVisibility: () => new Promise<boolean>((done) => (answer = done))
		});
		await expect.poll(asking.state).toBe('empty');
		await radio('Private').click();
		await expect.poll(asking.state).toBe('blocked');
		expect(asking.api.importEvent(full, true)).toBe(false);
		answer(true);
		await expect.element(radio('Private')).toHaveAttribute('aria-checked', 'true');
		await expect.poll(asking.state).toBe('empty');

		// Detached from its key.
		await asking.screen.rerender({ draftKey: `${viewer.did}:other` });
		await expect.poll(asking.state).toBe('blocked');
		await asking.screen.unmount();

		// Signed out, and unmounted.
		const out = openNew({ viewer: { ...viewer, isLoggedIn: false } });
		await wait();
		expect(out.state()).toBe('blocked');
		await out.screen.unmount();
		expect(out.state()).toBe('blocked');
	});

	it('refuses a prefill it cannot read and changes nothing', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { api } = openNew();
		await expect.poll(() => api.getImportState()).toBe('empty');
		expect(api.importEvent({ name: 'Bad', startsAt: 'not a date' }, true)).toBe(false);
		expect(api.importEvent({ name: 'Bad', timezone: 'Mars/Olympus' }, true)).toBe(false);
		await wait();
		await expect.element(title()).toHaveTextContent('');
		expect(draftKeys()).toEqual([]);
		expect(api.getImportState()).toBe('empty');
	});

	describe('another tab and storage', () => {
		const otherTab = (name: string, audience = 'private') => {
			const key = `${EVENT_DRAFT_PREFIX}${newKey}`;
			const draft = {
				v: 1,
				rev: `other-${name}`,
				savedAt: Date.now(),
				audience,
				base: null,
				patch: { name }
			};
			localStorage.setItem(key, JSON.stringify(draft));
			return localStorage.getItem(key);
		};

		it('does not replace a draft another tab wrote after it was asked, nor touch the form', async () => {
			const { api, state } = openNew({ visibilityOptions: all });
			await expect.poll(state).toBe('empty');
			// While the page fetches, another tab stores a private draft under the same key.
			const theirs = otherTab('Tab B secret');
			expect(api.importEvent(full)).toBe(false);
			expect(api.importEvent(full, true)).toBe(false);
			await wait();
			expect(localStorage.getItem(`${EVENT_DRAFT_PREFIX}${newKey}`)).toBe(theirs);
			await expect.element(title()).toHaveTextContent('');

			// Asked again, the page sees work to replace, and can replace it once confirmed.
			expect(state()).toBe('replace');
			expect(api.importEvent(full)).toBe(false);
			expect(api.importEvent(full, true)).toBe(true);
			await expect.element(title()).toHaveTextContent('Imported meetup');
			await expect.poll(() => stored()[0]?.patch.name).toBe('Imported meetup');
		});

		it('refuses a draft that changed again after the page asked', async () => {
			const { api, state } = openNew();
			await expect.poll(state).toBe('empty');
			otherTab('First');
			expect(state()).toBe('replace');
			const theirs = otherTab('Second');
			expect(api.importEvent(full, true)).toBe(false);
			expect(localStorage.getItem(`${EVENT_DRAFT_PREFIX}${newKey}`)).toBe(theirs);
		});

		it('keeps the draft and the form when the import cannot be stored', async () => {
			const first = openNew();
			await title().fill('Older work');
			await expect.poll(() => stored()[0]?.patch.name).toBe('Older work');
			await first.screen.unmount();

			const { api, state } = openNew();
			await expect.element(title()).toHaveTextContent('Older work');
			await expect.poll(state).toBe('replace');
			const before = localStorage.getItem(draftKeys()[0]);
			const quota = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
				throw new DOMException('full', 'QuotaExceededError');
			});
			expect(api.importEvent(full, true)).toBe(false);
			await wait();
			await expect.element(title()).toHaveTextContent('Older work');
			expect(localStorage.getItem(draftKeys()[0])).toBe(before);
			expect(state()).toBe('replace');
			quota.mockRestore();
			expect(api.importEvent(full, true)).toBe(true);
			await expect.poll(() => stored()[0]?.patch.name).toBe('Imported meetup');
		});

		it('still imports where storage refuses and nothing is stored', async () => {
			vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
				throw new DOMException('denied', 'SecurityError');
			});
			const { api, state } = openNew();
			await expect.poll(state).toBe('empty');
			expect(api.importEvent(full)).toBe(true);
			await expect.element(title()).toHaveTextContent('Imported meetup');
		});
	});

	it('keeps imported dates that match the opening ones across a reload an hour later', async () => {
		const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
		const opening = defaultStart();
		const end = opening.replace(/T(\d\d)/, (_, h) => `T${String(Number(h) + 1).padStart(2, '0')}`);
		// Skip near midnight, where adding an hour by hand would roll the date.
		if (opening.endsWith('T23:00')) return;
		const prefill = {
			name: 'At the next hour',
			startsAt: datetimeLocalToISO(opening, zone),
			endsAt: datetimeLocalToISO(end, zone),
			timezone: zone
		};
		const first = openNew();
		await expect.poll(first.state).toBe('empty');
		expect(first.api.importEvent(prefill)).toBe(true);
		await expect
			.poll(() => stored()[0]?.patch)
			.toMatchObject({ startsAt: opening, endsAt: end, timezone: zone });
		await title().fill('At the next hour, edited');
		await expect.poll(() => stored()[0]?.patch.name).toBe('At the next hour, edited');
		expect(stored()[0].patch).toMatchObject({ startsAt: opening, endsAt: end, timezone: zone });
		await first.screen.unmount();

		// An hour later, the form opens with other dates; the draft's come back.
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(Date.now() + 60 * 60 * 1000);
		try {
			const { adapter } = openNew();
			await expect.element(title()).toHaveTextContent('At the next hour, edited');
			await about().fill('Later words.');
			await expect.poll(() => stored()[0]?.patch.description).toBe('Later words.');
			expect(stored()[0].patch).toMatchObject({ startsAt: opening, endsAt: end, timezone: zone });
			const record = await published(adapter);
			expect(record).toMatchObject({ startsAt: prefill.startsAt, endsAt: prefill.endsAt });
		} finally {
			vi.useRealTimers();
		}
	});

	it('does not undo back to the replaced import in the title or the description', async () => {
		const { api, state } = openNew();
		await expect.poll(state).toBe('empty');
		api.importEvent({
			name: 'Import A',
			description: 'Words of A.',
			additionalData: { source: 'a' }
		});
		await expect.element(title()).toHaveTextContent('Import A');
		await placeCaret(title());
		await userEvent.keyboard(' typed');
		await placeCaret(about());
		await userEvent.keyboard(' More of A.');
		await expect.poll(() => stored()[0]?.patch.description).toContain('More of A.');

		expect(state()).toBe('replace');
		expect(
			api.importEvent(
				{ name: 'Import B', description: 'Words of B.', additionalData: { source: 'b' } },
				true
			)
		).toBe(true);
		await expect.element(title()).toHaveTextContent('Import B');
		await expect.element(about()).toHaveTextContent('Words of B.');

		for (const field of [title, about]) {
			await placeCaret(field());
			for (let i = 0; i < 5; i++) await userEvent.keyboard('{ControlOrMeta>}z{/ControlOrMeta}');
		}
		await wait();
		await expect.element(title()).toHaveTextContent('Import B');
		await expect.element(about()).toHaveTextContent('Words of B.');
		expect(JSON.stringify(stored())).not.toContain('of A');
		expect(stored()[0].additionalData).toEqual({ source: 'b' });

		// Typing and undoing in each still works, back to the import.
		await placeCaret(title());
		await userEvent.keyboard('!');
		await expect.element(title()).toHaveTextContent('Import B!');
		await userEvent.keyboard('{ControlOrMeta>}z{/ControlOrMeta}');
		await expect.element(title()).toHaveTextContent('Import B');
		await placeCaret(about());
		await userEvent.keyboard('?');
		await expect.element(about()).toHaveTextContent('Words of B.?');
		await userEvent.keyboard('{ControlOrMeta>}z{/ControlOrMeta}');
		await expect.element(about()).toHaveTextContent('Words of B.');
	});
});
