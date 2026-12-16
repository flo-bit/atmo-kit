/**
 * The event editor's form values and the pure conversions around them: a new event's values,
 * an existing record's values, and which fields differ between two sets. No runes and no DOM,
 * so all of it is unit tested. `form.svelte.ts` holds the values; `save.ts` writes them.
 */

import { parseDateTime } from '@internationalized/date';
import type { FlatEventRecord } from '../contrail.js';
import { isoToDatetimeLocalInTz } from '../date-format.js';
import { getEventThumbnail } from '../event-media.js';
import { defaultTheme, type EventTheme } from '../theme.js';
import { DEFAULT_PRESET } from '../thumbnails/designs.js';
import {
	stripModePrefix,
	type EventEditorPrefill,
	type EventLocation,
	type EventMode,
	type Visibility
} from './types.js';

/**
 * The event's cover image, as one choice:
 * - `default`: the preset a new event gets without asking. Saved like `preset`, except that the
 *   event is still created when the image does not upload.
 * - `preset`: a preset the host picked. Drawn when the event is saved.
 * - `file`: an image the host picked, or one a prefill supplied.
 * - `existing`: the cover the record already has, kept as it is.
 * - `none`: no cover; saving takes an existing one away.
 */
export type EventCover =
	| { kind: 'default' }
	| { kind: 'preset'; preset: string }
	| { kind: 'file'; file: File }
	| { kind: 'existing' }
	| { kind: 'none' };

export type EventFormValues = {
	name: string;
	/** Markdown, as the description editor writes it. */
	description: string;
	/** Wall-clock `YYYY-MM-DDTHH:mm` in `timezone`. */
	startsAt: string;
	endsAt: string;
	timezone: string;
	mode: EventMode;
	visibility: Visibility;
	theme: EventTheme;
	links: Array<{ uri: string; name: string }>;
	/** The address the editor shows. */
	location: EventLocation | null;
	/**
	 * True when saving writes `location` as all of the event's locations. False keeps an existing
	 * record's locations untouched, with the other kinds of location and the extra address fields
	 * the editor does not show.
	 */
	replaceLocations: boolean;
	cover: EventCover;
};

const ADDRESS = 'community.lexicon.location.address';
const ADDRESS_FIELDS = ['street', 'locality', 'region', 'country'] as const;

/** The preset that is drawn for this cover when the event is saved, if any. */
export function coverPreset(cover: EventCover): string | null {
	return cover.kind === 'default' ? DEFAULT_PRESET : cover.kind === 'preset' ? cover.preset : null;
}

/** The date line drawn on a preset cover. */
export function coverDate(startsAt: string): string {
	if (!startsAt) return '';
	const d = new Date(startsAt);
	if (isNaN(d.getTime())) return '';
	return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/** The end that goes with a start: unchanged when it is later, else one hour after the start. */
export function endAfterStart(startsAt: string, endsAt: string): string {
	if (!startsAt) return endsAt;
	const start = parseDateTime(startsAt);
	if (endsAt && start.compare(parseDateTime(endsAt)) < 0) return endsAt;
	// CalendarDateTime prints "YYYY-MM-DDTHH:mm:ss"; the pickers use "YYYY-MM-DDTHH:mm".
	return start.add({ hours: 1 }).toString().slice(0, 16);
}

/** Why these values can't be saved, or null when they can. */
export function invalidReason(values: EventFormValues): string | null {
	if (!values.name.trim()) return 'Name is required.';
	if (!values.startsAt) return 'Start date is required.';
	if (!values.endsAt) return 'End date is required.';
	if (parseDateTime(values.endsAt).compare(parseDateTime(values.startsAt)) <= 0)
		return 'End time must be after the start time.';
	return null;
}

/**
 * A new event's values: empty, or what a prefill supplies. Without a prefill the dates stay
 * empty, and the date pickers fill them in when they mount.
 */
export function newEventValues(options: {
	/** The viewer's timezone, used unless the prefill names one. */
	timezone: string;
	visibility: Visibility;
	prefill?: EventEditorPrefill | null;
	/** Colors to start from instead of the default theme's. */
	theme?: Partial<EventTheme>;
}): EventFormValues {
	const { prefill, theme } = options;
	const timezone = prefill?.timezone ?? options.timezone;
	return {
		name: prefill?.name ?? '',
		description: prefill?.description ?? '',
		startsAt: prefill?.startsAt ? isoToDatetimeLocalInTz(prefill.startsAt, timezone) : '',
		endsAt: prefill?.endsAt ? isoToDatetimeLocalInTz(prefill.endsAt, timezone) : '',
		timezone,
		mode: prefill?.mode ?? 'inperson',
		visibility: options.visibility,
		theme: {
			...defaultTheme,
			accentColor: theme?.accentColor ?? defaultTheme.accentColor,
			...(theme?.baseColor ? { baseColor: theme.baseColor } : {})
		},
		links: prefill?.links ? prefill.links.map((link) => ({ ...link })) : [],
		location: prefill?.location ? { ...prefill.location } : null,
		// A new event has no locations to keep.
		replaceLocations: true,
		cover: prefill?.thumbnailFile
			? { kind: 'file', file: prefill.thumbnailFile }
			: { kind: 'default' }
	};
}

/** True when the record's locations are exactly what the editor would write for its address. */
function editorWroteLocations(locations: FlatEventRecord['locations']): boolean {
	if (locations === undefined) return true;
	if (locations.length !== 1 || locations[0].$type !== ADDRESS) return false;
	return Object.entries(locations[0]).every(
		([key, value]) =>
			key === '$type' ||
			((ADDRESS_FIELDS as readonly string[]).includes(key) && typeof value === 'string' && !!value)
	);
}

/** An existing event's values, read from its record. */
export function recordToValues(
	record: FlatEventRecord,
	options: {
		/** The viewer's timezone, for a record that names none. */
		timezone: string;
		/** The page's current choice. The record only tells Public from Unlisted, so Private stays. */
		visibility: Visibility;
	}
): EventFormValues {
	// The authored timezone, so the wall-clock fields land in that zone and not the viewer's.
	const timezone = record.timezone || options.timezone;
	const address = record.locations?.find((location) => location.$type === ADDRESS) as
		EventLocation | undefined;
	const location: EventLocation = {};
	for (const field of ADDRESS_FIELDS) if (address?.[field]) location[field] = address[field];
	return {
		name: record.name || '',
		description: record.description || '',
		startsAt: record.startsAt ? isoToDatetimeLocalInTz(record.startsAt, timezone) : '',
		endsAt: record.endsAt ? isoToDatetimeLocalInTz(record.endsAt, timezone) : '',
		timezone,
		mode: record.mode ? stripModePrefix(record.mode) : 'inperson',
		visibility:
			options.visibility === 'private'
				? 'private'
				: record.preferences?.showInDiscovery === false
					? 'unlisted'
					: 'public',
		theme: { ...(record.theme ?? defaultTheme) },
		links: record.uris ? record.uris.map((link) => ({ uri: link.uri, name: link.name || '' })) : [],
		location: address ? location : null,
		// Writing the address back changes nothing when it is all the record has, so the form can
		// return to unchanged after a location is removed and added again.
		replaceLocations: editorWroteLocations(record.locations),
		cover: getEventThumbnail(record.media) ? { kind: 'existing' } : { kind: 'none' }
	};
}

/**
 * A copy that shares nothing editable with the original. A picked file keeps its identity. A new
 * field that holds an object or an array needs a line here.
 */
export function copyValues<T extends Partial<EventFormValues>>(values: T): T {
	const copy = { ...values };
	if (copy.theme) copy.theme = { ...copy.theme };
	if (copy.location) copy.location = { ...copy.location };
	if (copy.links) copy.links = copy.links.map((link) => ({ ...link }));
	if (copy.cover) copy.cover = { ...copy.cover };
	return copy;
}

/** What each field stands for in the saved record, as something `===` can compare. */
function meaning(values: EventFormValues): Record<keyof EventFormValues, unknown> {
	const { theme, location, cover } = values;
	const preset = coverPreset(cover);
	return {
		name: values.name.trim(),
		description: values.description.trim(),
		startsAt: values.startsAt,
		endsAt: values.endsAt,
		timezone: values.timezone,
		mode: values.mode,
		visibility: values.visibility,
		theme: JSON.stringify([theme.name, theme.accentColor, theme.baseColor]),
		links: JSON.stringify(values.links.map((link) => [link.uri, link.name])),
		location: JSON.stringify(location && ADDRESS_FIELDS.map((field) => location[field] || '')),
		replaceLocations: values.replaceLocations,
		// A new event's default cover and the same preset picked by hand save the same image.
		cover: cover.kind === 'file' ? cover.file : preset ? `preset:${preset}` : cover.kind
	};
}

/**
 * The fields whose saved meaning differs between two sets of values, in the order of
 * `EventFormValues`. Empty when saving either would write the same event. Whitespace the record
 * trims does not count, and a picked image is the same only when it is the same file.
 */
export function changedFields(
	a: EventFormValues,
	b: EventFormValues
): Array<keyof EventFormValues> {
	const before = meaning(a);
	const after = meaning(b);
	return (Object.keys(before) as Array<keyof EventFormValues>).filter(
		(field) => before[field] !== after[field]
	);
}
