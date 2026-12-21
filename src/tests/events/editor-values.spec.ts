import { describe, expect, it } from 'vitest';
import type { FlatEventRecord } from '../../lib/events/contrail.js';
import { saveEvent, valuesToRecord } from '../../lib/events/editor/save.js';
import {
	changedFields,
	changesOnRecord,
	copyValues,
	coverPreset,
	defaultStart,
	endAfterStart,
	importedValues,
	invalidReason,
	newEventValues,
	recordToValues,
	type EventFormValues
} from '../../lib/events/editor/values.js';
import { defaultTheme } from '../../lib/events/theme.js';

const did = 'did:plc:abcdefghijklmnopqrstuvwx';
const address = 'community.lexicon.location.address';
const record: FlatEventRecord = {
	$type: 'community.lexicon.calendar.event',
	did,
	rkey: 'test-event',
	uri: `at://${did}/community.lexicon.calendar.event/test-event`,
	cid: 'bafycid',
	name: 'Small web, big ideas',
	description: 'An evening of projects.',
	startsAt: '2099-10-24T18:30:00Z',
	endsAt: '2099-10-24T21:00:00Z',
	timezone: 'Europe/Berlin',
	createdAt: '2026-10-01T12:00:00Z',
	mode: 'community.lexicon.calendar.event#hybrid',
	theme: { name: 'blobs', accentColor: 'purple', baseColor: 'mist' },
	uris: [{ uri: 'https://example.com/tickets', name: 'Tickets' }, { uri: 'https://example.com' }],
	locations: [{ $type: address, street: 'Main St 1', locality: 'Berlin', country: 'DE' }],
	media: [{ role: 'thumbnail', content: { $type: 'blob', ref: { $link: 'bafythumb' } } }],
	preferences: { showInDiscovery: false },
	additionalData: { source: 'import' },
	rsvpsCount: 3
};
const load = (data: FlatEventRecord, visibility: EventFormValues['visibility'] = 'public') =>
	recordToValues(data, { timezone: 'America/New_York', visibility });
/** The record an edit of `loaded` into `values` saves, against the record as it is now. */
async function save(
	values: EventFormValues,
	eventData: FlatEventRecord | null,
	loaded: EventFormValues = eventData ? load(eventData) : values
) {
	let saved: Record<string, unknown> = {};
	await saveEvent(values, {
		loaded,
		eventData,
		rkey: 'test-event',
		// With no cover to offer, the record's media pass through and nothing is drawn.
		images: false,
		writeVisibility: true,
		adapter: {
			uploadBlob: async () => {
				throw new Error('nothing to upload');
			},
			resolveHandle: async () => did,
			putRecord: async ({ record }) => {
				saved = record;
				return { uri: 'at://saved' };
			}
		}
	});
	return saved;
}

describe("a new event's values", () => {
	it('are empty, with the default cover and the viewer timezone', () => {
		expect(newEventValues({ timezone: 'Europe/Berlin', visibility: 'public' })).toEqual({
			name: '',
			description: '',
			startsAt: '',
			endsAt: '',
			timezone: 'Europe/Berlin',
			mode: 'inperson',
			visibility: 'public',
			theme: defaultTheme,
			links: [],
			location: null,
			cover: { kind: 'default' }
		});
	});

	it('take what a prefill supplies, with dates in its timezone', () => {
		const file = new File(['x'], 'cover.png', { type: 'image/png' });
		const prefill = {
			name: 'Dinner',
			description: 'Bring a friend.',
			startsAt: '2099-01-01T18:00:00.000Z',
			endsAt: '2099-01-01T20:00:00.000Z',
			timezone: 'Asia/Tokyo',
			mode: 'virtual' as const,
			location: { locality: 'Tokyo', country: 'JP' },
			links: [{ uri: 'https://example.com', name: 'Site' }],
			thumbnailFile: file
		};
		const values = newEventValues({ timezone: 'Europe/Berlin', visibility: 'private', prefill });
		expect(values).toMatchObject({
			name: 'Dinner',
			description: 'Bring a friend.',
			startsAt: '2099-01-02T03:00',
			endsAt: '2099-01-02T05:00',
			timezone: 'Asia/Tokyo',
			mode: 'virtual',
			visibility: 'private',
			location: { locality: 'Tokyo', country: 'JP' },
			links: [{ uri: 'https://example.com', name: 'Site' }]
		});
		expect(values.cover).toEqual({ kind: 'file', file });
		expect((values.cover as { file: File }).file).toBe(file);
		// The prefill is the page's own object; the form must not edit it.
		expect(values.location).not.toBe(prefill.location);
		expect(values.links[0]).not.toBe(prefill.links[0]);
	});

	it("start from the embedder's colors when given", () => {
		const values = newEventValues({
			timezone: 'UTC',
			visibility: 'public',
			theme: { accentColor: 'teal' }
		});
		expect(values.theme).toEqual({ ...defaultTheme, accentColor: 'teal' });
	});
});

describe("an existing event's values", () => {
	it('are read from its record, with dates in its own timezone', () => {
		expect(load(record)).toEqual({
			name: 'Small web, big ideas',
			description: 'An evening of projects.',
			startsAt: '2099-10-24T20:30',
			endsAt: '2099-10-24T23:00',
			timezone: 'Europe/Berlin',
			mode: 'hybrid',
			visibility: 'unlisted',
			theme: { name: 'blobs', accentColor: 'purple', baseColor: 'mist' },
			links: [
				{ uri: 'https://example.com/tickets', name: 'Tickets' },
				{ uri: 'https://example.com', name: '' }
			],
			location: { street: 'Main St 1', locality: 'Berlin', country: 'DE' },
			cover: { kind: 'existing' }
		});
	});

	it('fall back where the record says nothing', () => {
		const bare: FlatEventRecord = {
			did,
			rkey: 'bare',
			uri: 'at://x',
			name: 'Bare',
			startsAt: '2099-10-24T18:30:00Z',
			createdAt: '2026-10-01T12:00:00Z'
		};
		expect(load(bare)).toMatchObject({
			description: '',
			startsAt: '2099-10-24T14:30',
			// The editor shows, and saves, an end an hour after the start.
			endsAt: '2099-10-24T15:30',
			timezone: 'America/New_York',
			mode: 'inperson',
			visibility: 'public',
			theme: defaultTheme,
			links: [],
			location: null,
			cover: { kind: 'none' }
		});
	});

	it("keep the page's Private, which the record can't tell", () => {
		expect(load(record, 'private').visibility).toBe('private');
		expect(load({ ...record, preferences: undefined }, 'unlisted').visibility).toBe('public');
	});

	it('show a flyer as the cover, and no cover for a header alone', () => {
		const content = { $type: 'blob' as const, ref: { $link: 'x' } };
		expect(load({ ...record, media: [{ role: 'flyer', content }] }).cover.kind).toBe('existing');
		expect(load({ ...record, media: [{ role: 'header', content }] }).cover.kind).toBe('none');
	});

	it('show the first address, and skip a null a legacy record holds', () => {
		const locations = [
			null,
			{ $type: 'community.lexicon.location.geo', latitude: '1' },
			{ $type: address, name: 'Venue', locality: 'Berlin', country: 'DE' }
		] as unknown as FlatEventRecord['locations'];
		expect(load({ ...record, locations }).location).toEqual({ locality: 'Berlin', country: 'DE' });
		expect(load({ ...record, locations: [] }).location).toBeNull();
	});

	it('save again with a null among their locations', async () => {
		const locations = [null, { $type: address, locality: 'Berlin', country: 'Germany' }];
		const eventData = { ...record, locations } as unknown as FlatEventRecord;
		const saved = await save({ ...load(eventData), name: 'Renamed' }, eventData);
		expect(saved.locations).toEqual([null, { $type: address, locality: 'Berlin', country: 'DE' }]);
	});
});

describe('the record saved from values', () => {
	it('is the same event when nothing was edited', async () => {
		const saved = await save(load(record), record);
		expect(saved).toMatchObject({
			$type: 'community.lexicon.calendar.event',
			name: record.name,
			description: record.description,
			startsAt: '2099-10-24T18:30:00.000Z',
			endsAt: '2099-10-24T21:00:00.000Z',
			timezone: 'Europe/Berlin',
			createdAt: record.createdAt,
			mode: record.mode,
			theme: record.theme,
			locations: record.locations,
			media: record.media,
			preferences: { showInDiscovery: false },
			additionalData: { source: 'import' }
		});
		expect(saved.uris).toEqual([
			{ uri: 'https://example.com/tickets', name: 'Tickets' },
			{ uri: 'https://example.com', name: '' }
		]);
		for (const key of ['did', 'rkey', 'uri', 'cid', 'rsvpsCount'])
			expect(saved).not.toHaveProperty(key);
	});

	it('keeps locations the editor does not show, until the host changes the location', async () => {
		const locations = [
			{ $type: address, name: 'Venue', street: 'Main St 1', country: 'DE' },
			{ $type: 'community.lexicon.location.geo', latitude: '52.5', longitude: '13.4' }
		];
		const eventData = { ...record, locations };
		const values = load(eventData);
		expect((await save({ ...values, name: 'Renamed' }, eventData)).locations).toEqual(locations);
		// Taken away and chosen again, the location is unchanged, so the record keeps all it has.
		const again = { ...values, location: { street: 'Main St 1', country: 'de' } };
		expect((await save(again, eventData)).locations).toEqual(locations);
		const moved = { ...values, location: { locality: 'Wien', country: 'AT' } };
		expect((await save(moved, eventData)).locations).toEqual([
			{ $type: address, locality: 'Wien', country: 'AT' }
		]);
		expect(await save({ ...values, location: null }, eventData)).not.toHaveProperty('locations');
	});

	it('writes edited fields, in the timezone of the values', async () => {
		const values: EventFormValues = {
			...load(record),
			name: '  Renamed  ',
			description: '',
			startsAt: '2099-11-01T10:00',
			endsAt: '2099-11-01T12:00',
			timezone: 'UTC',
			mode: 'virtual',
			visibility: 'public',
			links: []
		};
		const saved = await save(values, record);
		expect(saved).toMatchObject({
			name: 'Renamed',
			startsAt: '2099-11-01T10:00:00.000Z',
			endsAt: '2099-11-01T12:00:00.000Z',
			timezone: 'UTC',
			mode: 'community.lexicon.calendar.event#virtual',
			preferences: { showInDiscovery: true }
		});
		expect(saved).not.toHaveProperty('uris');
	});

	it('saves a cleared description as none, without the facets that pointed into it', async () => {
		const facets = [
			{
				index: { byteStart: 0, byteEnd: 7 },
				features: [{ $type: 'app.bsky.richtext.facet#tag', tag: 'webdev' }]
			}
		];
		const eventData = { ...record, description: '#webdev tonight', facets };
		expect(await save({ ...load(eventData), name: 'Renamed' }, eventData)).toMatchObject({
			description: '#webdev tonight',
			facets
		});
		for (const description of ['', '  \n ']) {
			const saved = await save({ ...load(eventData), description }, eventData);
			expect(saved).not.toHaveProperty('description');
			expect(saved).not.toHaveProperty('facets');
		}
	});

	it('saves the facets of the new text when a description changes', async () => {
		const tag = (byteStart: number, byteEnd: number, name: string) => ({
			index: { byteStart, byteEnd },
			features: [{ $type: 'app.bsky.richtext.facet#tag', tag: name }]
		});
		const eventData = { ...record, description: '#webdev tonight', facets: [tag(0, 7, 'webdev')] };
		const plain = await save({ ...load(eventData), description: 'Just words now' }, eventData);
		expect(plain.description).toBe('Just words now');
		expect(plain).not.toHaveProperty('facets');
		const moved = await save({ ...load(eventData), description: 'Tonight: #music' }, eventData);
		expect(moved.facets).toEqual([tag(9, 15, 'music')]);
	});

	it('leaves the discovery preference alone when no choice was offered', async () => {
		const values = { ...load(record), visibility: 'public' as const };
		const saved = await valuesToRecord(values, {
			eventData: record,
			media: undefined,
			replaceLocations: false,
			writeVisibility: false,
			resolveHandle: async () => did
		});
		expect(saved.preferences).toEqual({ showInDiscovery: false });
		expect(saved).not.toHaveProperty('media');
	});

	it("carries a prefill's extra data into a new event only", async () => {
		const values = {
			...newEventValues({ timezone: 'UTC', visibility: 'unlisted' }),
			name: 'Dinner',
			startsAt: '2099-01-01T18:00',
			endsAt: '2099-01-01T20:00'
		};
		const context = {
			media: undefined,
			replaceLocations: false,
			writeVisibility: true,
			additionalData: { rsvpMode: 'external' },
			resolveHandle: async () => did
		};
		const created = await valuesToRecord(values, { ...context, eventData: null });
		expect(created.additionalData).toEqual({ rsvpMode: 'external' });
		expect(created.preferences).toEqual({ showInDiscovery: false });
		const edited = await valuesToRecord(load(record), { ...context, eventData: record });
		expect(edited.additionalData).toEqual({ source: 'import' });
	});
});

describe('a save against a record that changed since the form loaded', () => {
	const blob = (cid: string) => ({ $type: 'blob' as const, ref: { $link: cid } });
	const opened: FlatEventRecord = {
		did,
		rkey: 'test-event',
		uri: 'at://x',
		name: 'Opened',
		startsAt: '2099-10-24T18:30:00Z',
		endsAt: '2099-10-24T21:00:00Z',
		timezone: 'UTC',
		createdAt: '2026-10-01T12:00:00Z',
		locations: [{ $type: address, locality: 'Berlin', country: 'DE' }]
	};
	// What someone else saved in the meantime, in every field the editor shows.
	const refreshed = {
		...opened,
		name: 'Renamed elsewhere',
		description: 'Now with @someone.example.com',
		startsAt: '2099-11-01T10:00:00Z',
		endsAt: '2099-11-01T12:00:00Z',
		timezone: 'Europe/Berlin',
		mode: 'community.lexicon.calendar.event#virtual',
		theme: { name: 'blobs', accentColor: 'teal', baseColor: 'slate' },
		uris: [
			{ uri: 'https://example.com/new', name: 'New' },
			{ uri: 'https://grain.social/profile/x/gallery/y', name: 'Grain photo album' }
		],
		locations: [
			{ $type: address, name: 'New venue', locality: 'Hamburg', country: 'DE' },
			{ $type: 'community.lexicon.location.geo', latitude: '53.5', longitude: '10' }
		],
		media: [
			{ role: 'thumbnail', content: blob('new-cover') },
			{ role: 'header', content: blob('new-header') }
		],
		additionalData: { added: 'elsewhere' },
		somethingUnknown: { kept: true }
	} as FlatEventRecord;
	const loaded = load(opened);

	it('writes only the changed field, and keeps the rest of the newer record', async () => {
		const saved = await save({ ...loaded, mode: 'hybrid' }, refreshed, loaded);
		expect(saved).toMatchObject({
			name: 'Renamed elsewhere',
			description: 'Now with @someone.example.com',
			startsAt: '2099-11-01T10:00:00.000Z',
			endsAt: '2099-11-01T12:00:00.000Z',
			timezone: 'Europe/Berlin',
			mode: 'community.lexicon.calendar.event#hybrid',
			theme: refreshed.theme,
			uris: refreshed.uris,
			locations: refreshed.locations,
			media: refreshed.media,
			additionalData: { added: 'elsewhere' },
			somethingUnknown: { kept: true }
		});
		expect(saved.facets).toEqual([
			{
				index: { byteStart: 9, byteEnd: 29 },
				features: [{ $type: 'app.bsky.richtext.facet#mention', did }]
			}
		]);
	});

	it('writes every field the host did change', async () => {
		const edited: EventFormValues = {
			...loaded,
			name: 'Mine',
			description: 'My text',
			startsAt: '2099-12-01T09:00',
			endsAt: '2099-12-01T10:00',
			theme: { name: 'warp', accentColor: 'red', baseColor: 'zinc' },
			links: [{ uri: 'https://example.com/mine', name: 'Mine' }],
			location: { locality: 'Wien', country: 'AT' }
		};
		const saved = await save(edited, refreshed, loaded);
		expect(saved).toMatchObject({
			name: 'Mine',
			description: 'My text',
			// The moment the host chose, in the timezone they chose it in.
			startsAt: '2099-12-01T09:00:00.000Z',
			endsAt: '2099-12-01T10:00:00.000Z',
			timezone: 'UTC',
			theme: edited.theme,
			uris: edited.links,
			locations: [{ $type: address, locality: 'Wien', country: 'AT' }],
			media: refreshed.media,
			somethingUnknown: { kept: true }
		});
	});

	it('takes the changed fields from the form and the others from the record', () => {
		const values = { ...loaded, name: 'Mine' };
		const merged = changesOnRecord(values, ['name'], refreshed, { timezone: 'UTC' });
		expect(merged).toEqual({ ...load(refreshed), name: 'Mine' });
		expect(merged.cover).toEqual({ kind: 'existing' });
	});

	describe('and its visibility', () => {
		const unlisted = { ...refreshed, preferences: { showInDiscovery: false } };
		const listed = { ...refreshed, preferences: { showInDiscovery: true } };

		it('stays Unlisted, with the new description, when only the title is edited', async () => {
			// The form loaded Public and still shows it; the record became Unlisted since.
			expect(loaded.visibility).toBe('public');
			const saved = await save({ ...loaded, name: 'Only the title' }, unlisted, loaded);
			expect(saved).toMatchObject({
				name: 'Only the title',
				description: 'Now with @someone.example.com',
				uris: refreshed.uris,
				preferences: { showInDiscovery: false }
			});
		});

		it("is the host's choice once they switch it", async () => {
			const toUnlisted = await save({ ...loaded, visibility: 'unlisted' }, listed, loaded);
			expect(toUnlisted.preferences).toEqual({ showInDiscovery: false });
			const wasUnlisted = load(unlisted);
			const toPublic = await save({ ...wasUnlisted, visibility: 'public' }, unlisted, wasUnlisted);
			expect(toPublic.preferences).toEqual({ showInDiscovery: true });
			// Switched to what the newer record says anyway: still the host's choice.
			const agreed = await save({ ...loaded, visibility: 'unlisted' }, unlisted, loaded);
			expect(agreed.preferences).toEqual({ showInDiscovery: false });
		});

		it('is never listed while the page keeps it Private, whatever the record says', async () => {
			// Private from the start: the form loaded it and nothing changed.
			const opened = load(listed, 'private');
			expect((await save({ ...opened, name: 'Renamed' }, listed, opened)).preferences).toEqual({
				showInDiscovery: false
			});
			// Private chosen in the editor, or set by the page after it loaded.
			const chosen = await save({ ...loaded, visibility: 'private' }, listed, loaded);
			expect(chosen.preferences).toEqual({ showInDiscovery: false });
			// Back from Private to Public is a change, so it is written.
			const back = await save({ ...opened, visibility: 'public' }, unlisted, opened);
			expect(back.preferences).toEqual({ showInDiscovery: true });
		});

		it('keeps other preferences of the newer record', async () => {
			const more = { ...unlisted, preferences: { showInDiscovery: false, other: 1 } };
			const saved = await save({ ...loaded, name: 'Renamed' }, more as FlatEventRecord, loaded);
			expect(saved.preferences).toEqual({ showInDiscovery: false, other: 1 });
		});
	});

	it('gives an unchanged form the values it loaded when the record is the same', () => {
		expect(changesOnRecord(loaded, [], opened, { timezone: 'UTC' })).toEqual(loaded);
	});
});

describe('which fields changed', () => {
	const base = load(record);
	const edit = (patch: Partial<EventFormValues>) => changedFields(base, { ...base, ...patch });

	it('is none for a copy', () => {
		expect(changedFields(base, copyValues(base))).toEqual([]);
	});

	it('names each edited field', () => {
		expect(edit({ name: 'Other' })).toEqual(['name']);
		expect(edit({ startsAt: '2099-10-24T20:45', timezone: 'UTC' })).toEqual([
			'startsAt',
			'timezone'
		]);
		expect(edit({ theme: { ...base.theme, accentColor: 'red' } })).toEqual(['theme']);
		expect(edit({ links: base.links.slice(0, 1) })).toEqual(['links']);
		expect(edit({ links: [...base.links].reverse() })).toEqual(['links']);
		expect(edit({ visibility: 'public' })).toEqual(['visibility']);
		expect(edit({ cover: { kind: 'none' } })).toEqual(['cover']);
		expect(edit({ location: null })).toEqual(['location']);
		expect(edit({ cover: { kind: 'preset', preset: 'plain' } })).toEqual(['cover']);
	});

	it('ignores what saving would not write differently', () => {
		expect(edit({ name: `  ${base.name} `, description: `${base.description}\n\n` })).toEqual([]);
		expect(edit({ location: { ...base.location, region: '' } })).toEqual([]);
		expect(
			edit({ theme: { ...base.theme }, links: base.links.map((link) => ({ ...link })) })
		).toEqual([]);
	});

	it('compares a country by its code', () => {
		const here = { locality: 'Berlin', country: 'DE' };
		const at = (country: string) =>
			changedFields({ ...base, location: here }, { ...base, location: { ...here, country } });
		expect(at('de')).toEqual([]);
		expect(at('Germany')).toEqual([]);
		expect(at('DEU')).toEqual([]);
		expect(at('AT')).toEqual(['location']);
		expect(at('Atlantis')).toEqual(['location']);
	});

	it('compares covers by what is saved', () => {
		const fresh = newEventValues({ timezone: 'UTC', visibility: 'public' });
		const cover = (value: EventFormValues['cover']) =>
			changedFields(fresh, { ...fresh, cover: value });
		const file = new File(['x'], 'a.png');
		// The default preset picked by hand draws the same image, but it is the host's choice now:
		// it fails the save when it does not upload, and a restored form has to know that.
		expect(coverPreset(fresh.cover, 0)).toBe('modular');
		expect(coverPreset(fresh.cover, 3)).toBe('plain');
		expect(cover({ kind: 'preset', preset: 'plain' })).toEqual(['cover']);
		expect(cover({ kind: 'default' })).toEqual([]);
		expect(cover({ kind: 'preset', preset: 'gradient' })).toEqual(['cover']);
		expect(cover({ kind: 'none' })).toEqual(['cover']);
		expect(cover({ kind: 'file', file })).toEqual(['cover']);
		const picked = { ...fresh, cover: { kind: 'file' as const, file } };
		expect(changedFields(picked, copyValues(picked))).toEqual([]);
		expect(
			changedFields(picked, { ...picked, cover: { kind: 'file', file: new File(['x'], 'a.png') } })
		).toEqual(['cover']);
	});
});

describe('the end that goes with a start', () => {
	it('stays when it is later', () => {
		expect(endAfterStart('2030-06-15T10:00', '2030-06-15T10:01')).toBe('2030-06-15T10:01');
	});
	it('is an hour after the start when missing, equal or earlier', () => {
		expect(endAfterStart('2030-06-15T23:30', '')).toBe('2030-06-16T00:30');
		expect(endAfterStart('2030-06-15T10:00', '2030-06-15T10:00')).toBe('2030-06-15T11:00');
		expect(endAfterStart('2030-06-15T10:00', '2030-06-14T12:00')).toBe('2030-06-15T11:00');
	});
	it('is left alone without a start', () => {
		expect(endAfterStart('', '2030-06-15T10:00')).toBe('2030-06-15T10:00');
	});
});

describe('values that cannot be saved', () => {
	const ok = { ...load(record) };
	it.each([
		[{ name: '  ' }, 'Name is required.'],
		[{ startsAt: '' }, 'Start date is required.'],
		[{ endsAt: '' }, 'End date is required.'],
		[{ endsAt: ok.startsAt }, 'End time must be after the start time.']
	])('%o: %s', (patch, reason) => {
		expect(invalidReason({ ...ok, ...patch })).toBe(reason);
	});
	it('are told from ones that can', () => {
		expect(invalidReason(ok)).toBeNull();
	});
});

describe('importedValues', () => {
	const options = {
		timezone: 'Europe/Berlin',
		visibility: 'private' as const,
		dates: { startsAt: '2099-01-01T10:00', endsAt: '2099-01-01T11:00' }
	};

	it("gives fields the prefill leaves out a new event's values and the opening dates", () => {
		expect(importedValues({ name: 'Only a name' }, options)).toEqual({
			...newEventValues({ timezone: 'Europe/Berlin', visibility: 'private' }),
			name: 'Only a name',
			...options.dates
		});
	});

	it('puts an end after an imported start, and keeps a later one', () => {
		const start = { startsAt: '2099-06-01T16:00:00.000Z', timezone: 'UTC' };
		expect(importedValues(start, options)).toMatchObject({
			startsAt: '2099-06-01T16:00',
			endsAt: '2099-06-01T17:00'
		});
		expect(importedValues({ ...start, endsAt: '2099-06-01T19:00:00.000Z' }, options)).toMatchObject(
			{ endsAt: '2099-06-01T19:00' }
		);
	});

	it('throws for a date or timezone it cannot read', () => {
		expect(() => importedValues({ startsAt: 'soon' }, options)).toThrow();
		expect(() => importedValues({ timezone: 'Mars/Olympus' }, options)).toThrow();
	});

	it('starts by default at the next full hour', () => {
		expect(defaultStart(new Date(2099, 0, 1, 9, 30))).toBe('2099-01-01T10:00');
		expect(defaultStart(new Date(2099, 11, 31, 23, 5))).toBe('2100-01-01T00:00');
	});
});
