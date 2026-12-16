import { describe, expect, it } from 'vitest';
import { eventForm } from '../../lib/events/editor/form.svelte.js';
import { newEventValues } from '../../lib/events/editor/values.js';

const initial = () => ({
	...newEventValues({ timezone: 'UTC', visibility: 'public' }),
	name: 'Dinner',
	startsAt: '2099-01-01T18:00',
	endsAt: '2099-01-01T20:00',
	links: [{ uri: 'https://example.com', name: 'Site' }],
	location: { locality: 'Berlin', country: 'DE' }
});

describe('the event form', () => {
	it('opens unchanged, on a copy of what it was given', () => {
		const given = initial();
		const form = eventForm(given);
		expect(form.dirty).toBe(false);
		expect(form.changed).toEqual([]);
		expect(form.values).toEqual(given);
		expect(form.loaded).toEqual(given);
		form.values.links[0].name = 'Other';
		form.values.location!.locality = 'Wien';
		expect(given.links[0].name).toBe('Site');
		expect(form.loaded.links[0].name).toBe('Site');
		expect(form.loaded.location).toEqual({ locality: 'Berlin', country: 'DE' });
	});

	it('says which fields changed, and is unchanged again once they are undone', () => {
		const form = eventForm(initial());
		form.values.name = 'Supper';
		form.values.theme = { ...form.values.theme, accentColor: 'teal' };
		form.values.links = [...form.values.links, { uri: 'https://example.org', name: '' }];
		expect(form.dirty).toBe(true);
		expect(form.changed).toEqual(['name', 'theme', 'links']);

		form.values.name = 'Dinner';
		form.values.theme = { ...form.values.theme, accentColor: form.loaded.theme.accentColor };
		expect(form.changed).toEqual(['links']);
		form.values.links = form.values.links.slice(0, 1);
		expect(form.dirty).toBe(false);
	});

	it('is unchanged again after a cover or a location is picked and put back', () => {
		const form = eventForm(initial());
		const file = new File(['x'], 'cover.png', { type: 'image/png' });
		form.apply({ cover: { kind: 'file', file } });
		form.apply({ location: null, replaceLocations: true });
		expect(form.changed).toEqual(['location', 'cover']);
		form.apply({ cover: { kind: 'preset', preset: 'plain' } });
		form.apply({ location: { country: 'DE', locality: 'Berlin' }, replaceLocations: true });
		expect(form.dirty).toBe(false);
	});

	it('applies a patch over the current values without moving the loaded ones', () => {
		const form = eventForm(initial());
		const patch = { name: 'Supper', location: { locality: 'Wien', country: 'AT' } };
		form.apply(patch);
		expect(form.values).toMatchObject(patch);
		expect(form.values.endsAt).toBe('2099-01-01T20:00');
		expect(form.loaded.name).toBe('Dinner');
		expect(form.changed).toEqual(['name', 'location']);
		form.values.location!.locality = 'Graz';
		expect(patch.location.locality).toBe('Wien');
	});

	it('resets to the loaded values', () => {
		const form = eventForm(initial());
		form.apply({ name: 'Supper', links: [] });
		form.reset();
		expect(form.dirty).toBe(false);
		expect(form.values).toEqual(initial());
	});

	it('takes new loaded values, such as a record read on mount', () => {
		const form = eventForm(initial());
		form.values.name = 'Typed too early';
		const record = { ...initial(), name: 'From the record', mode: 'virtual' as const };
		form.reset(record);
		expect(form.loaded).toEqual(record);
		expect(form.values).toEqual(record);
		expect(form.dirty).toBe(false);
		form.values.mode = 'hybrid';
		expect(form.changed).toEqual(['mode']);
		expect(record.mode).toBe('virtual');
	});

	it('gives a snapshot that later edits do not reach', () => {
		const form = eventForm(initial());
		const file = new File(['x'], 'cover.png', { type: 'image/png' });
		form.apply({ cover: { kind: 'file', file } });
		const snapshot = form.snapshot();
		form.values.name = 'Supper';
		form.values.links.push({ uri: 'https://example.org', name: '' });
		form.values.location!.locality = 'Wien';
		form.values.theme.accentColor = 'teal';
		form.apply({ cover: { kind: 'none' } });
		expect(snapshot).toEqual({ ...initial(), cover: { kind: 'file', file } });
		// A plain object, safe to hand to a save or to storage code.
		expect(structuredClone({ ...snapshot, cover: null })).toEqual({ ...snapshot, cover: null });
		expect((snapshot.cover as { file: File }).file).toBe(file);
	});
});
