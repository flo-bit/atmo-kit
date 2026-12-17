import { describe, expect, it } from 'vitest';
import {
	EVENT_DRAFT_LIMIT,
	EVENT_DRAFT_MAX_AGE,
	EVENT_DRAFT_PREFIX,
	applyDraftPatch,
	cleanDraftPatch,
	eventDraftStorageKey,
	fingerprint,
	readEventDraft,
	recordVersion,
	removeEventDraft,
	toDraftPatch,
	writeEventDraft,
	type EventDraft
} from '../../lib/events/editor/draft.js';
import { newEventValues } from '../../lib/events/editor/values.js';
import { event } from './fixtures.js';

/** localStorage as a Map; `quota` makes writes beyond that many characters fail. */
function memoryStorage(quota = Infinity) {
	const items = new Map<string, string>();
	return {
		items,
		get length() {
			return items.size;
		},
		key: (index: number) => [...items.keys()][index] ?? null,
		getItem: (key: string) => items.get(key) ?? null,
		setItem(key: string, value: string) {
			if (value.length > quota) throw new DOMException('full', 'QuotaExceededError');
			items.set(key, value);
		},
		removeItem: (key: string) => void items.delete(key)
	};
}

const key = eventDraftStorageKey('did:plc:host:new');
const draft = (patch: EventDraft['patch'], rev = 'r1'): Omit<EventDraft, 'savedAt'> => ({
	rev,
	audience: 'public',
	base: null,
	patch
});
const loaded = () => ({
	...newEventValues({ timezone: 'UTC', visibility: 'public' }),
	name: 'Dinner',
	startsAt: '2099-01-01T18:00',
	endsAt: '2099-01-01T20:00'
});

describe('draft patches', () => {
	it('hold only what changed, never the visibility, and the moment whole', () => {
		const before = loaded();
		expect(toDraftPatch({ ...before, visibility: 'private' }, before)).toEqual({});
		expect(toDraftPatch({ ...before, name: 'Supper', endsAt: '2099-01-01T21:00' }, before)).toEqual(
			{
				name: 'Supper',
				startsAt: '2099-01-01T18:00',
				endsAt: '2099-01-01T21:00',
				timezone: 'UTC'
			}
		);
	});

	it('keep no file, only that there was one', () => {
		const before = loaded();
		const file = new File(['x'], 'cover.png', { type: 'image/png' });
		const patch = toDraftPatch({ ...before, cover: { kind: 'file', file } }, before);
		expect(patch).toEqual({ cover: { kind: 'file' } });
		expect(JSON.stringify(patch)).not.toContain('cover.png');
	});

	it('go back onto loaded values, asking for a picked image again', () => {
		const onto = { ...loaded(), cover: { kind: 'existing' as const } };
		expect(applyDraftPatch(onto, { name: 'Supper', cover: { kind: 'file' } })).toEqual({
			values: { ...onto, name: 'Supper' },
			readd: true
		});
		expect(
			applyDraftPatch(onto, { cover: { kind: 'preset', preset: 'waves' } }).values.cover
		).toEqual({ kind: 'preset', preset: 'waves' });
		// A preset that no longer exists leaves the cover as it is.
		expect(
			applyDraftPatch(onto, { cover: { kind: 'preset', preset: 'gone' } }).values.cover
		).toEqual({ kind: 'existing' });
		expect(applyDraftPatch(onto, { cover: { kind: 'none' } }).values.cover).toEqual({
			kind: 'none'
		});
	});
});

describe('record versions', () => {
	it('change with the saved content and the cover, not with counts', () => {
		const blob = (link: string) => ({ $type: 'blob' as const, ref: { $link: link } });
		const withCover = (link: string) => ({
			...event,
			media: [{ role: 'thumbnail', content: blob(link) }]
		});
		expect(recordVersion(event)).toBe(recordVersion({ ...event, rsvpsCount: 4 }));
		expect(recordVersion(event)).not.toBe(recordVersion({ ...event, name: 'Other' }));
		expect(recordVersion(withCover('a'))).not.toBe(recordVersion(withCover('b')));
	});
});

describe('fingerprints', () => {
	it('are the same for the same value and differ otherwise', () => {
		expect(fingerprint({ name: 'a' })).toBe(fingerprint({ name: 'a' }));
		expect(fingerprint({ name: 'a' })).not.toBe(fingerprint({ name: 'b' }));
	});
});

describe('stored event drafts', () => {
	it('reads back what was written', () => {
		const storage = memoryStorage();
		const patch = {
			name: 'Dinner',
			description: 'Bring **a friend**.',
			startsAt: '2099-10-24T18:30',
			endsAt: '2099-10-24T21:00',
			timezone: 'Europe/Berlin',
			mode: 'hybrid' as const,
			theme: { name: 'blobs', accentColor: 'sky', baseColor: 'zinc' },
			links: [{ uri: 'https://example.com', name: 'Tickets' }],
			location: { street: 'Main St 1', locality: 'Berlin', country: 'de' },
			cover: { kind: 'preset' as const, preset: 'waves' }
		};
		const written = {
			...draft(patch),
			audience: 'unlisted' as const,
			base: 'v1',
			additionalData: { source: 'https://lu.ma/x' }
		};
		expect(writeEventDraft(key, written, { storage, now: 1000 })).toBe(true);
		expect(readEventDraft(key, { storage, now: 2000 })).toEqual({ ...written, savedAt: 1000 });
	});

	it('is nothing when there is no draft, no storage, or storage throws', () => {
		expect(readEventDraft(key, { storage: memoryStorage() })).toBeNull();
		expect(readEventDraft(key, { storage: null })).toBeNull();
		expect(writeEventDraft(key, draft({ name: 'a' }), { storage: null })).toBe(false);
		const broken = {
			length: 0,
			key: () => null,
			getItem() {
				throw new Error('denied');
			},
			setItem() {
				throw new Error('denied');
			},
			removeItem() {
				throw new Error('denied');
			}
		};
		expect(readEventDraft(key, { storage: broken })).toBeNull();
		expect(writeEventDraft(key, draft({ name: 'a' }), { storage: broken })).toBe(false);
		expect(() => removeEventDraft(key, 'r1', { storage: broken })).not.toThrow();
		expect(() => removeEventDraft(key, undefined, { storage: null })).not.toThrow();
	});

	it('reports a draft that does not fit, and keeps the one before', () => {
		const storage = memoryStorage(200);
		expect(writeEventDraft(key, draft({ name: 'short' }), { storage })).toBe(true);
		expect(writeEventDraft(key, draft({ description: 'x'.repeat(500) }), { storage })).toBe(false);
		expect(readEventDraft(key, { storage })?.patch).toEqual({ name: 'short' });
	});

	it('removes only the version it names, so a tab leaves a newer one alone', () => {
		const storage = memoryStorage();
		writeEventDraft(key, draft({ name: 'other tab' }, 'r2'), { storage });
		removeEventDraft(key, 'r1', { storage });
		expect(readEventDraft(key, { storage })?.patch.name).toBe('other tab');
		removeEventDraft(key, 'r2', { storage });
		expect(storage.items.size).toBe(0);
		writeEventDraft(key, draft({ name: 'a' }), { storage });
		removeEventDraft(key, undefined, { storage });
		expect(storage.items.size).toBe(0);
	});

	it('drops a draft that is too old', () => {
		const storage = memoryStorage();
		writeEventDraft(key, draft({ name: 'a' }), { storage, now: 0 });
		expect(readEventDraft(key, { storage, now: EVENT_DRAFT_MAX_AGE })).not.toBeNull();
		expect(readEventDraft(key, { storage, now: EVENT_DRAFT_MAX_AGE + 1 })).toBeNull();
		expect(storage.items.size).toBe(0);
	});

	it('drops what it cannot read', () => {
		const storage = memoryStorage();
		for (const raw of [
			'not json',
			'{"v":2,"rev":"r","savedAt":1,"audience":"public","patch":{"name":"a"}}',
			'{"v":1,"rev":"r","savedAt":1,"audience":"secret","patch":{"name":"a"}}',
			'{"v":1,"rev":"r","savedAt":1,"audience":"public","patch":{}}',
			'{"v":1}',
			'[]'
		]) {
			storage.setItem(key, raw);
			expect(readEventDraft(key, { storage, now: 1 })).toBeNull();
			expect(storage.items.size).toBe(0);
		}
	});

	it('keeps a limited number of drafts, the newest ones, and leaves other keys alone', () => {
		const storage = memoryStorage();
		storage.setItem('something-else', 'kept');
		storage.setItem(`${EVENT_DRAFT_PREFIX}broken`, 'not json');
		const keyOf = (i: number) => eventDraftStorageKey(`event-${i}`);
		for (let i = 0; i < EVENT_DRAFT_LIMIT + 5; i++)
			writeEventDraft(keyOf(i), draft({ name: `Event ${i}` }), { storage, now: i });
		expect(storage.items.size).toBe(EVENT_DRAFT_LIMIT + 1);
		expect(storage.getItem('something-else')).toBe('kept');
		expect(readEventDraft(keyOf(4), { storage, now: 100 })).toBeNull();
		expect(readEventDraft(keyOf(5), { storage, now: 100 })?.patch.name).toBe('Event 5');
		// Writing an existing draft again removes nothing.
		writeEventDraft(keyOf(5), draft({ name: 'Again' }), { storage, now: 200 });
		expect(storage.items.size).toBe(EVENT_DRAFT_LIMIT + 1);
	});
});

describe('patches read back from storage', () => {
	it('keep only well-formed fields', () => {
		expect(
			cleanDraftPatch({
				name: 5,
				description: 'ok',
				startsAt: 'tomorrow',
				endsAt: '',
				timezone: 'Mars/Olympus',
				mode: 'online',
				visibility: 'public',
				theme: { name: 'blobs' },
				links: [{ uri: 'https://example.com', name: 'a', extra: 1 }, { uri: 1 }, 'x'],
				location: { locality: 'Berlin', country: 7, other: 'x' },
				cover: { kind: 'file', file: 'blob:abc' },
				unknown: true
			})
		).toEqual({
			description: 'ok',
			links: [{ uri: 'https://example.com', name: 'a' }],
			location: { locality: 'Berlin' },
			cover: { kind: 'file' }
		});
		expect(cleanDraftPatch(null)).toEqual({});
		// Shaped like a date and time, but none the editor's parser takes: the moment is dropped whole.
		expect(
			cleanDraftPatch({ startsAt: '2099-13-45T99:99', endsAt: '2099-02-30T10:00', timezone: 'UTC' })
		).toEqual({});
		expect(
			cleanDraftPatch({ startsAt: '2099-02-28T10:00', endsAt: '2099-02-28T11:00', timezone: 'UTC' })
		).toEqual({ startsAt: '2099-02-28T10:00', endsAt: '2099-02-28T11:00', timezone: 'UTC' });
		expect(cleanDraftPatch({ location: null, cover: { kind: 'huge' } })).toEqual({
			location: null
		});
	});
});
