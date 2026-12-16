import { describe, expect, it } from 'vitest';
import type { FlatEventRecord } from '../../lib/events/contrail.js';
import { valuesToRecord } from '../../lib/events/editor/save.js';
import {
	changedFields,
	copyValues,
	coverPreset,
	endAfterStart,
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
const save = (values: EventFormValues, eventData: FlatEventRecord | null) =>
	valuesToRecord(values, {
		eventData,
		media: eventData?.media,
		writeVisibility: true,
		resolveHandle: async () => did
	});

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
			replaceLocations: true,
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
			replaceLocations: true,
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
			endsAt: '',
			timezone: 'America/New_York',
			mode: 'inperson',
			visibility: 'public',
			theme: defaultTheme,
			links: [],
			location: null,
			replaceLocations: true,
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

	it.each([
		[
			'an address with fields the editor does not show',
			[{ $type: address, name: 'Venue', country: 'DE' }]
		],
		['a location of another kind', [{ $type: 'community.lexicon.location.geo', latitude: '1' }]],
		[
			'more than one location',
			[
				{ $type: address, country: 'DE' },
				{ $type: address, country: 'AT' }
			]
		],
		['an empty list', []]
	])('leave the locations of a record with %s untouched', (_, locations) => {
		expect(load({ ...record, locations }).replaceLocations).toBe(false);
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
		expect((await save(values, eventData)).locations).toEqual(locations);
		const moved = {
			...values,
			location: { locality: 'Wien', country: 'AT' },
			replaceLocations: true
		};
		expect((await save(moved, eventData)).locations).toEqual([
			{ $type: address, locality: 'Wien', country: 'AT' }
		]);
		const removed = { ...values, location: null, replaceLocations: true };
		expect(await save(removed, eventData)).not.toHaveProperty('locations');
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

	it('leaves the discovery preference alone when no choice was offered', async () => {
		const values = { ...load(record), visibility: 'public' as const };
		const saved = await valuesToRecord(values, {
			eventData: record,
			media: undefined,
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
	});

	it('ignores what saving would not write differently', () => {
		expect(edit({ name: `  ${base.name} `, description: `${base.description}\n\n` })).toEqual([]);
		expect(edit({ location: { ...base.location, region: '' } })).toEqual([]);
		expect(
			edit({ theme: { ...base.theme }, links: base.links.map((link) => ({ ...link })) })
		).toEqual([]);
	});

	it('tells a kept location from one that replaces what the record has', () => {
		const kept = { ...base, replaceLocations: false };
		expect(changedFields(kept, { ...kept, replaceLocations: true })).toEqual(['replaceLocations']);
	});

	it('compares covers by what is saved', () => {
		const fresh = newEventValues({ timezone: 'UTC', visibility: 'public' });
		const cover = (value: EventFormValues['cover']) =>
			changedFields(fresh, { ...fresh, cover: value });
		const file = new File(['x'], 'a.png');
		// Picking the default preset by hand saves the image the event had coming anyway.
		expect(cover({ kind: 'preset', preset: coverPreset(fresh.cover)! })).toEqual([]);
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
