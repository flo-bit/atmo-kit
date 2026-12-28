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
import { automaticCover, isCoverDesign, type EventCoverDesign } from '../thumbnails/designs.js';
import { normalizeCountryCode } from './location.js';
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
	/**
	 * The address the editor shows. A record can hold more: other kinds of location, and address
	 * fields the editor has no input for. Saving keeps those unless this field changed.
	 */
	location: EventLocation | null;
	cover: EventCover;
};

const ADDRESS = 'community.lexicon.location.address';
const ADDRESS_FIELDS = ['street', 'locality', 'region', 'country'] as const;

/** The preset that is drawn for this cover when the event is saved, if any. */
export function coverPreset(cover: EventCover, seed: number): EventCoverDesign | null {
	if (cover.kind === 'default') return automaticCover(seed);
	return cover.kind === 'preset' && isCoverDesign(cover.preset) ? cover.preset : null;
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

/**
 * The start a new event's date picker opens with: the next full hour in the browser's own zone,
 * as `YYYY-MM-DDTHH:mm`.
 */
export function defaultStart(now = new Date()): string {
	const next = new Date(now);
	next.setMinutes(0, 0, 0);
	next.setHours(next.getHours() + 1);
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}T${pad(next.getHours())}:${pad(next.getMinutes())}`;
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
		cover: prefill?.thumbnailFile
			? { kind: 'file', file: prefill.thumbnailFile }
			: { kind: 'default' }
	};
}

/**
 * The values an import puts in a new event's form: all of them, from `prefill` where it has a
 * field and as a new event's otherwise. Dates the prefill leaves out are `dates`, normally those
 * the form opened with; an end that is missing or not after the start is one hour after it. The
 * visibility is `visibility`, the form's own. Throws for a date or timezone it can't read.
 */
export function importedValues(
	prefill: EventEditorPrefill,
	options: {
		timezone: string;
		visibility: Visibility;
		theme?: Partial<EventTheme>;
		dates: { startsAt: string; endsAt: string };
	}
): EventFormValues {
	// Throws for a timezone the browser does not know, as reading a date in it would.
	if (prefill.timezone) new Intl.DateTimeFormat('en', { timeZone: prefill.timezone });
	const values = newEventValues({ ...options, prefill });
	const startsAt = values.startsAt || options.dates.startsAt;
	const endsAt = values.startsAt ? values.endsAt : values.endsAt || options.dates.endsAt;
	return { ...values, startsAt, endsAt: startsAt ? endAfterStart(startsAt, endsAt) : endsAt };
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
	// A legacy record can hold a null in its locations.
	const address = record.locations?.find((location) => location?.$type === ADDRESS) as
		EventLocation | undefined;
	const location: EventLocation = {};
	for (const field of ADDRESS_FIELDS) if (address?.[field]) location[field] = address[field];
	const startsAt = record.startsAt ? isoToDatetimeLocalInTz(record.startsAt, timezone) : '';
	const endsAt = record.endsAt ? isoToDatetimeLocalInTz(record.endsAt, timezone) : '';
	return {
		name: record.name || '',
		description: record.description || '',
		startsAt,
		// The editor always shows an end after the start, and saves the one it shows.
		endsAt: endAfterStart(startsAt, endsAt),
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
		// The country as it is saved, so "de", "DE" and "Germany" are one country.
		location: JSON.stringify(
			location && [
				location.street || '',
				location.locality || '',
				location.region || '',
				normalizeCountryCode(location.country) ?? (location.country || '')
			]
		),
		// The automatic default and the same preset picked by hand draw the same image, but they
		// are different choices: only the picked one fails the save when it does not upload.
		cover:
			cover.kind === 'file'
				? cover.file
				: cover.kind === 'preset'
					? `preset:${cover.preset}`
					: cover.kind
	};
}

/**
 * The fields whose saved meaning differs between two sets of values, in the order of
 * `EventFormValues`. Whitespace the record trims does not count, a country is compared by its
 * code, and a picked image is the same only when it is the same file.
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

const WHEN = ['startsAt', 'endsAt', 'timezone'] as const;

/**
 * The values to save for an existing event: the fields that changed since the form loaded, taken
 * from the form, over everything else as the record has it now. The record may be newer than the
 * one the form loaded, so a field the host did not touch is never written from the form.
 *
 * The start, end and timezone are one moment, so when any of them changed all three come from
 * the form.
 *
 * Visibility follows the same rule for what the record can say: Public or Unlisted is written
 * from the form only when the host changed it, and is otherwise the record's own. Private is not
 * in the record. The page decides it through the editor's bound `visibility`, which the form
 * mirrors, so a form on Private stays Private whatever the record says.
 */
export function changesOnRecord(
	values: EventFormValues,
	changed: ReadonlyArray<keyof EventFormValues>,
	record: FlatEventRecord,
	options: {
		/** For a record that names no timezone: the one the form loaded with. */
		timezone: string;
	}
): EventFormValues {
	const fields = new Set<keyof EventFormValues>(changed);
	if (WHEN.some((field) => fields.has(field))) for (const field of WHEN) fields.add(field);
	const current = recordToValues(record, { ...options, visibility: values.visibility });
	return { ...current, ...Object.fromEntries([...fields].map((field) => [field, values[field]])) };
}
