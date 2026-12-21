/**
 * Local drafts for `EventEditor`: unsaved changes kept in this browser's localStorage only. One
 * entry per `draftKey` the page passes, holding the audience the changes were made under and a
 * patch of the fields that differ from the values the form loaded with. No runes and no DOM
 * beyond the storage it is given, so all of it is unit tested.
 */

import { parseDateTime } from '@internationalized/date';
import type { FlatEventRecord } from '../contrail.js';
import type { EventTheme } from '../theme.js';
import { isCoverDesign } from '../thumbnails/designs.js';
import type { EventLocation, EventMode, Visibility } from './types.js';
import { changedFields, copyValues, endAfterStart, type EventFormValues } from './values.js';

/**
 * The cover as a draft keeps it. A picked image is not kept, only that there was one, so the
 * editor can ask for it again.
 */
export type EventDraftCover =
	| { kind: 'default' }
	| { kind: 'preset'; preset: string }
	| { kind: 'existing' }
	| { kind: 'none' }
	| { kind: 'file' };

/** The changed fields. Visibility is not one of them: it is the draft's `audience`. */
export type EventDraftPatch = {
	name?: string;
	description?: string;
	/** Wall-clock `YYYY-MM-DDTHH:mm` in `timezone`. The three are always kept together. */
	startsAt?: string;
	endsAt?: string;
	timezone?: string;
	mode?: EventMode;
	theme?: EventTheme;
	links?: Array<{ uri: string; name: string }>;
	location?: EventLocation | null;
	cover?: EventDraftCover;
};

export type EventDraft = {
	/** Who wrote this version of the draft, so a tab only removes a draft it knows. */
	rev: string;
	/** When it was written, in milliseconds. */
	savedAt: number;
	/** The visibility the changes were made under. */
	audience: Visibility;
	/** The version of the event the changes were made to; null for a new event. */
	base: string | null;
	patch: EventDraftPatch;
	/** A new event's imported extras, so an import outlasts a reload. */
	additionalData?: Record<string, unknown>;
};

export type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
type Options = { storage?: DraftStorage | null; now?: number };

export const EVENT_DRAFT_PREFIX = 'atmo-kit:event-draft:';
/** A draft nobody came back to is dropped after 30 days. */
export const EVENT_DRAFT_MAX_AGE = 30 * 24 * 60 * 60 * 1000;
/** At most this many drafts are kept; the oldest go first. */
export const EVENT_DRAFT_LIMIT = 20;
const VERSION = 1;
const WHEN = ['startsAt', 'endsAt', 'timezone'] as const;

/** The browser's localStorage, or null on the server and where it is switched off. */
function localStore(): DraftStorage | null {
	try {
		return globalThis.localStorage ?? null;
	} catch {
		return null;
	}
}
const storageOf = (options: Options) =>
	options.storage === undefined ? localStore() : options.storage;

/** The storage key for the page's `draftKey`. */
export function eventDraftStorageKey(draftKey: string): string {
	return EVENT_DRAFT_PREFIX + draftKey;
}

/** A short fingerprint of a value, to notice later that it changed. Not a secure hash. */
export function fingerprint(value: unknown): string {
	const text = JSON.stringify(value) ?? '';
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(36);
}

/**
 * The version of an event's saved content, its cover image included. Counts and other data the
 * page adds to the record do not change it.
 */
export function recordVersion(saved: FlatEventRecord | Record<string, unknown>): string {
	const record = saved as Partial<FlatEventRecord>;
	const { name, description, startsAt, endsAt, timezone, mode, status, theme, uris } = record;
	const { locations, media, preferences } = record;
	return fingerprint([
		name,
		description,
		startsAt,
		endsAt,
		timezone,
		mode,
		status,
		theme,
		uris,
		locations,
		media,
		preferences?.showInDiscovery
	]);
}

/** A new random id for a draft version. */
export function draftRev(): string {
	return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function coverToDraft(cover: EventFormValues['cover']): EventDraftCover {
	if (cover.kind === 'preset') return { kind: 'preset', preset: cover.preset };
	if (cover.kind === 'file') return { kind: 'file' };
	return { kind: cover.kind };
}

/**
 * The fields of `values` whose meaning differs from `reference`, as a draft keeps them. The
 * start, end and timezone are one moment, so when one differs all three are kept.
 */
export function toDraftPatch(values: EventFormValues, reference: EventFormValues): EventDraftPatch {
	const fields = new Set(changedFields(reference, values));
	fields.delete('visibility');
	if (WHEN.some((field) => fields.has(field))) for (const field of WHEN) fields.add(field);
	const copy = copyValues(values);
	const patch: Record<string, unknown> = {};
	for (const field of fields)
		patch[field] = field === 'cover' ? coverToDraft(copy.cover) : copy[field];
	return patch as EventDraftPatch;
}

/**
 * `onto` with a draft's fields. A picked image can't come back, so the cover stays and `readd`
 * says that one has to be added again. A cover the form can't show (a preset that no longer
 * exists, or an event image the event no longer has) also stays as it is.
 */
export function applyDraftPatch(
	onto: EventFormValues,
	patch: EventDraftPatch
): { values: EventFormValues; readd: boolean } {
	const { cover, ...fields } = patch;
	const values = { ...copyValues(onto), ...copyValues(fields as Partial<EventFormValues>) };
	let readd = false;
	if (cover?.kind === 'file') readd = true;
	else if (cover?.kind === 'preset') {
		if (isCoverDesign(cover.preset)) values.cover = { kind: 'preset', preset: cover.preset };
	} else if (cover?.kind === 'existing') {
		// Only an event that has a cover can keep it.
	} else if (cover) values.cover = { kind: cover.kind };
	if (values.startsAt) values.endsAt = endAfterStart(values.startsAt, values.endsAt);
	return { values, readd };
}

const isString = (value: unknown): value is string => typeof value === 'string';
const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
const VISIBILITIES: readonly unknown[] = ['public', 'unlisted', 'private'];
const isVisibility = (value: unknown): value is Visibility => VISIBILITIES.includes(value);

const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
/** Empty, or a date and time the editor's own parser takes: it throws on any other. */
function isDateTime(value: unknown): value is string {
	if (value === '') return true;
	if (!isString(value) || !DATE_TIME.test(value)) return false;
	try {
		parseDateTime(value);
		return true;
	} catch {
		return false;
	}
}

function isTimezone(value: unknown): value is string {
	if (!isString(value) || !value) return false;
	try {
		new Intl.DateTimeFormat('en', { timeZone: value });
		return true;
	} catch {
		return false;
	}
}

/** Only the well-formed fields of a patch read back from storage. */
export function cleanDraftPatch(raw: unknown): EventDraftPatch {
	const patch: EventDraftPatch = {};
	if (!isObject(raw)) return patch;
	if (isString(raw.name)) patch.name = raw.name;
	if (isString(raw.description)) patch.description = raw.description;
	// The moment comes back whole or not at all.
	if (isDateTime(raw.startsAt) && isDateTime(raw.endsAt) && isTimezone(raw.timezone)) {
		patch.startsAt = raw.startsAt;
		patch.endsAt = raw.endsAt;
		patch.timezone = raw.timezone;
	}
	if (raw.mode === 'inperson' || raw.mode === 'virtual' || raw.mode === 'hybrid')
		patch.mode = raw.mode;
	const theme = raw.theme;
	if (
		isObject(theme) &&
		isString(theme.name) &&
		isString(theme.accentColor) &&
		isString(theme.baseColor)
	)
		patch.theme = { name: theme.name, accentColor: theme.accentColor, baseColor: theme.baseColor };
	if (Array.isArray(raw.links))
		patch.links = raw.links
			.filter(
				(link): link is { uri: string; name: string } =>
					isObject(link) && isString(link.uri) && isString(link.name)
			)
			.map(({ uri, name }) => ({ uri, name }));
	if (raw.location === null) patch.location = null;
	else if (isObject(raw.location)) {
		const location: EventLocation = {};
		for (const part of ['street', 'locality', 'region', 'country'] as const) {
			const value = raw.location[part];
			if (isString(value) && value) location[part] = value;
		}
		patch.location = location;
	}
	const cover = raw.cover;
	if (isObject(cover)) {
		if (cover.kind === 'preset' && isString(cover.preset))
			patch.cover = { kind: 'preset', preset: cover.preset };
		else if (
			cover.kind === 'default' ||
			cover.kind === 'existing' ||
			cover.kind === 'none' ||
			cover.kind === 'file'
		)
			patch.cover = { kind: cover.kind };
	}
	return patch;
}

function parse(raw: string | null, now: number): EventDraft | null {
	if (!raw) return null;
	try {
		const value: unknown = JSON.parse(raw);
		if (!isObject(value) || value.v !== VERSION) return null;
		const { rev, savedAt, audience, base } = value;
		if (!isString(rev) || typeof savedAt !== 'number' || !isVisibility(audience)) return null;
		if (now - savedAt > EVENT_DRAFT_MAX_AGE) return null;
		const patch = cleanDraftPatch(value.patch);
		if (Object.keys(patch).length === 0) return null;
		return {
			rev,
			savedAt,
			audience,
			base: isString(base) ? base : null,
			patch,
			...(isObject(value.additionalData) ? { additionalData: value.additionalData } : {})
		};
	} catch {
		return null;
	}
}

/** The draft stored under `key`, or null. One that is too old or unreadable is removed. */
export function readEventDraft(key: string, options: Options = {}): EventDraft | null {
	const storage = storageOf(options);
	if (!storage) return null;
	try {
		const raw = storage.getItem(key);
		const draft = parse(raw, options.now ?? Date.now());
		if (raw !== null && !draft) storage.removeItem(key);
		return draft;
	} catch {
		return null;
	}
}

/** Removes drafts that are too old or unreadable, then the oldest ones beyond `keep`. */
function prune(storage: DraftStorage, now: number, keep: number) {
	const drafts: Array<{ key: string; savedAt: number }> = [];
	const dead: string[] = [];
	for (let i = 0; i < storage.length; i++) {
		const key = storage.key(i);
		if (!key?.startsWith(EVENT_DRAFT_PREFIX)) continue;
		const draft = parse(storage.getItem(key), now);
		if (draft) drafts.push({ key, savedAt: draft.savedAt });
		else dead.push(key);
	}
	drafts.sort((a, b) => b.savedAt - a.savedAt);
	for (const key of [...dead, ...drafts.slice(Math.max(keep, 0)).map((draft) => draft.key)])
		storage.removeItem(key);
}

/**
 * Stores a draft. False when it could not be stored (no storage, it is switched off or full);
 * the editor carries on without one.
 */
export function writeEventDraft(
	key: string,
	draft: Omit<EventDraft, 'savedAt'>,
	options: Options = {}
): boolean {
	const storage = storageOf(options);
	if (!storage) return false;
	const now = options.now ?? Date.now();
	try {
		const value = JSON.stringify({ v: VERSION, ...draft, savedAt: now });
		if (storage.getItem(key) === null) prune(storage, now, EVENT_DRAFT_LIMIT - 1);
		storage.setItem(key, value);
		return true;
	} catch {
		return false;
	}
}

/**
 * The version of the readable draft stored under `key`, or null. Unlike `storedDraftRev` it
 * removes nothing, not even a draft that is too old or unreadable.
 */
export function peekDraftRev(key: string, options: Options = {}): string | null {
	const storage = storageOf(options);
	try {
		return (storage && parse(storage.getItem(key), options.now ?? Date.now())?.rev) ?? null;
	} catch {
		return null;
	}
}

/** The version of the draft stored under `key` as it is now, or null when there is none. */
export function storedDraftRev(key: string, options: Options = {}): string | null {
	return readEventDraft(key, options)?.rev ?? null;
}

/**
 * Removes the draft under `key`. With `rev`, only when the stored draft is still that version,
 * so a tab never removes a newer draft another tab wrote.
 */
export function removeEventDraft(key: string, rev?: string | null, options: Options = {}): void {
	const storage = storageOf(options);
	try {
		if (!storage) return;
		if (rev !== undefined) {
			const raw = storage.getItem(key);
			if (raw === null) return;
			let stored: unknown;
			try {
				stored = JSON.parse(raw);
			} catch {
				stored = null;
			}
			// An unreadable entry is nobody's draft.
			if (isObject(stored) && stored.rev !== rev && stored.v === VERSION) return;
		}
		storage.removeItem(key);
	} catch {
		// Nothing to remove where storage is unavailable.
	}
}
