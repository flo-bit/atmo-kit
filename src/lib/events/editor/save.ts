import { compressImage } from '../atproto-helpers.js';
import type { Token } from '@atcute/bluesky-richtext-parser';
import { detectTokens } from '../../richtext/detect.js';
import type { Facet } from '../../index.js';
import { datetimeLocalToISO } from '../date-format.js';
import { hashSeed, isCoverDesign } from '../thumbnails/designs.js';
import type { FlatEventRecord } from '../contrail.js';
import type { EventTheme } from '../theme.js';
import type { EventLocation, EventMode, Visibility } from './types.js';
import { normalizeEventLocations } from './location.js';
import type { EventData } from '../event-types.js';
import { getEventThumbnail } from '../event-media.js';
import { isEventSaveError, type EditorAdapter } from './adapter.js';
import {
	changedFields,
	changesOnRecord,
	coverDate,
	coverPreset,
	type EventFormValues
} from './values.js';

export async function tokensToFacets(
	tokens: Token[],
	resolveHandle: (handle: string) => Promise<string>
): Promise<Facet[]> {
	const encoder = new TextEncoder();
	const facets: Facet[] = [];
	let byteOffset = 0;

	for (const token of tokens) {
		const tokenBytes = encoder.encode(token.raw);
		const byteStart = byteOffset;
		const byteEnd = byteOffset + tokenBytes.length;

		if (token.type === 'mention') {
			try {
				const did = await resolveHandle(token.handle);
				if (did) {
					facets.push({
						index: { byteStart, byteEnd },
						features: [{ $type: 'app.bsky.richtext.facet#mention', did }]
					});
				}
			} catch {
				// skip unresolvable mentions
			}
		} else if (token.type === 'autolink') {
			facets.push({
				index: { byteStart, byteEnd },
				features: [{ $type: 'app.bsky.richtext.facet#link', uri: token.url }]
			});
		} else if (token.type === 'topic') {
			facets.push({
				index: { byteStart, byteEnd },
				features: [{ $type: 'app.bsky.richtext.facet#tag', tag: token.name }]
			});
		}

		byteOffset = byteEnd;
	}

	return facets;
}

/** Render a selected thumbnail preset to a PNG File so it can be uploaded
 *  as a blob like a user-provided image. Returns null if the preset design
 *  is missing or the canvas fails to produce a blob. */
export async function renderPresetThumbnail(args: {
	design: string;
	seed: number;
	name: string;
	dateStr: string;
	accent?: string;
}): Promise<File | null> {
	if (!isCoverDesign(args.design)) return null;
	// Keep the record builders importable in Node. Only a browser exporting
	// a preset needs Svelte's client renderer and the actual preview component.
	const { mount, unmount } = await import('svelte');
	const { default: EventCoverArt } = await import('../thumbnails/EventCoverArt.svelte');
	const target = document.createElement('div');
	const instance = mount(EventCoverArt, {
		target,
		props: {
			design: args.design,
			seed: args.seed,
			name: args.name.trim() || 'Event',
			date: args.dateStr,
			accent: args.accent
		}
	});
	const svg = target.querySelector('svg')!;
	svg.setAttribute('width', '800');
	svg.setAttribute('height', '800');
	const source = new XMLSerializer().serializeToString(svg);
	await unmount(instance);
	const image = new Image();
	const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' }));
	try {
		image.src = url;
		await image.decode();
	} finally {
		URL.revokeObjectURL(url);
	}
	const canvas = document.createElement('canvas');
	canvas.width = 800;
	canvas.height = 800;
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	ctx.drawImage(image, 0, 0);
	const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
	if (!blob) return null;
	return new File([blob], 'thumbnail.png', { type: 'image/png' });
}

export async function buildThumbnailMedia(args: {
	isNew: boolean;
	thumbnailChanged: boolean;
	thumbnailFile: File | null;
	existingMedia: Array<Record<string, unknown>>;
	/** Null leaves the new image out and keeps the media as it was. */
	uploadBlob: (blob: Blob) => Promise<Record<string, unknown> | null>;
	/**
	 * Set only when `thumbnailFile` is the default cover Kit drew for a new event without the
	 * host asking. The new media entry then carries `atmoGenerated: 'default'`.
	 */
	atmoGenerated?: 'default';
}): Promise<Array<Record<string, unknown>> | undefined> {
	const { isNew, thumbnailChanged, thumbnailFile, existingMedia, uploadBlob, atmoGenerated } = args;

	if (!isNew && !thumbnailChanged) {
		return existingMedia.length > 0 ? existingMedia : undefined;
	}

	// Editing a flyer should preserve its role and leave other media untouched.
	const role = getEventThumbnail(existingMedia)?.role ?? 'thumbnail';

	if (!thumbnailFile) {
		const remaining = existingMedia.filter((m) => m.role !== role);
		return remaining.length > 0 ? remaining : undefined;
	}

	const compressed = await compressImage(thumbnailFile);
	const blobRef = await uploadBlob(compressed.blob);
	if (!blobRef) return existingMedia.length > 0 ? existingMedia : undefined;

	return [
		...existingMedia.filter((m) => m.role !== role),
		{
			role,
			content: blobRef,
			aspect_ratio: {
				width: compressed.aspectRatio.width,
				height: compressed.aspectRatio.height
			},
			...(atmoGenerated === 'default' ? { atmoGenerated } : {})
		}
	];
}

export async function buildEventRecord(args: {
	eventData: FlatEventRecord | null;
	isNew: boolean;
	name: string;
	description: string;
	startsAt: string;
	endsAt: string;
	timezone: string;
	mode: EventMode;
	/** Null when no Public / Unlisted choice was offered: the discovery preference is left as it is. */
	visibility: Visibility | null;
	theme: EventTheme;
	links: Array<{ uri: string; name: string }>;
	location: EventLocation | null;
	locationChanged: boolean;
	media: Array<Record<string, unknown>> | undefined;
	resolveHandle: (handle: string) => Promise<string>;
}): Promise<Record<string, unknown>> {
	const {
		eventData,
		isNew,
		name,
		description,
		startsAt,
		endsAt,
		timezone,
		mode,
		visibility,
		theme,
		links,
		location,
		locationChanged,
		media,
		resolveHandle
	} = args;

	const createdAt = isNew
		? new Date().toISOString()
		: eventData?.createdAt || new Date().toISOString();

	// Spread original record to preserve unspecced fields (e.g. additionalData)
	const record: Record<string, unknown> = {
		...(eventData ? { ...eventData } : {}),
		$type: 'community.lexicon.calendar.event',
		createdWith: 'https://atmo.rsvp',
		name: name.trim(),
		mode: `community.lexicon.calendar.event#${mode}`,
		status: 'community.lexicon.calendar.event#scheduled',
		startsAt: datetimeLocalToISO(startsAt, timezone),
		timezone,
		createdAt,
		theme
	};
	// Remove flattened fields that aren't part of the actual record
	for (const k of [
		'cid',
		'did',
		'rkey',
		'uri',
		'rsvps',
		'rsvpsCount',
		'rsvpsGoingCount',
		'rsvpsInterestedCount',
		'rsvpsNotgoingCount'
	]) {
		delete record[k];
	}

	const trimmedDescription = description.trim();
	if (trimmedDescription) {
		record.description = trimmedDescription;
		const tokens = detectTokens(trimmedDescription);
		const facets = await tokensToFacets(tokens, resolveHandle);
		// The facets are always those of the text being saved: none when it has no tags, links
		// or mentions left.
		if (facets.length > 0) record.facets = facets;
		else delete record.facets;
	} else {
		// A cleared description is saved as none, and takes the facets that pointed into it along.
		delete record.description;
		delete record.facets;
	}

	if (endsAt) record.endsAt = datetimeLocalToISO(endsAt, timezone);
	if (media) record.media = media;
	else delete record.media;
	if (links.length > 0) record.uris = links;
	else delete record.uris;

	if (isNew || locationChanged) {
		delete record.locations;
		if (location) {
			record.locations = [
				{
					$type: 'community.lexicon.location.address',
					...location
				}
			];
		}
		// If changed/new but no location, locations stays undefined (removed/absent)
	} else if (eventData?.locations && eventData.locations.length > 0) {
		record.locations = eventData.locations;
	}

	// Normalize every address, including unchanged legacy locations and imported
	// names. Preserve other location variants and address metadata as-is.
	if (Array.isArray(record.locations)) {
		record.locations = normalizeEventLocations(
			record.locations as NonNullable<EventData['locations']>
		);
	}

	// With no visibility choice offered, the record keeps whatever preference it had. Only a public
	// event appears in discovery.
	if (visibility !== null) {
		const existingPrefs = ((record.preferences as Record<string, unknown> | undefined) ??
			{}) as Record<string, unknown>;
		record.preferences = {
			...existingPrefs,
			showInDiscovery: visibility === 'public'
		};
	}

	return record;
}

/**
 * The `media` to save for the form's cover: draws a preset, uploads a new image, and leaves the
 * event's other media as they are. Undefined when the event has no media left.
 */
export async function buildCoverMedia(
	values: EventFormValues,
	context: {
		/** The record being edited, or null for a new event. */
		eventData: FlatEventRecord | null;
		rkey: string;
		uploadBlob: (blob: Blob) => Promise<unknown>;
	}
): Promise<Array<Record<string, unknown>> | undefined> {
	const { cover } = values;
	const isNew = context.eventData === null;
	const seed = hashSeed(context.rkey);
	const preset = coverPreset(cover, seed);
	const file = preset
		? await renderPresetThumbnail({
				design: preset,
				seed,
				name: values.name,
				dateStr: coverDate(values.startsAt),
				accent: values.theme.accentColor
			}).catch((error) => {
				if (!isNew || cover.kind !== 'default') throw error;
				console.warn('Generated cover not rendered; saving the event without it:', error);
				return null;
			})
		: cover.kind === 'file'
			? cover.file
			: null;
	if (cover.kind === 'preset' && !file) throw new Error('Could not render the selected cover.');
	// The default cover a new event gets without asking isn't worth losing the event over, so
	// if it doesn't upload the event is saved without it. A cover the host chose, a preset as
	// much as an image, fails the save instead, so it is never left out without their knowing.
	// An EventSaveError fails the save whatever the cover: the adapter refused it on purpose.
	const optional = isNew && cover.kind === 'default';
	return buildThumbnailMedia({
		// Only that default is marked as Kit's own. A preset the host picked, even the same one, is not.
		atmoGenerated: optional ? 'default' : undefined,
		isNew,
		thumbnailChanged: cover.kind !== 'existing',
		thumbnailFile: file,
		existingMedia: (context.eventData?.media ?? []) as Array<Record<string, unknown>>,
		uploadBlob: async (blob) => {
			try {
				return (await context.uploadBlob(blob)) as Record<string, unknown>;
			} catch (e) {
				if (!optional || isEventSaveError(e)) throw e;
				console.warn('Generated cover not uploaded; saving the event without it:', e);
				return null;
			}
		}
	});
}

/** The record to save for the form's values, with the media `buildCoverMedia` returned. */
export async function valuesToRecord(
	values: EventFormValues,
	context: {
		/** The record being edited, or null for a new event. */
		eventData: FlatEventRecord | null;
		media: Array<Record<string, unknown>> | undefined;
		/**
		 * True to write the form's location as all of the event's locations. False keeps the
		 * record's locations as they are. A new event has none to keep.
		 */
		replaceLocations: boolean;
		/** False when the editor offered no visibility choice: the discovery preference stays. */
		writeVisibility: boolean;
		/** Extra data a new event's prefill carries into its record. */
		additionalData?: Record<string, unknown>;
		resolveHandle: (handle: string) => Promise<string>;
	}
): Promise<Record<string, unknown>> {
	const isNew = context.eventData === null;
	const record = await buildEventRecord({
		eventData: context.eventData,
		isNew,
		name: values.name,
		description: values.description,
		startsAt: values.startsAt,
		endsAt: values.endsAt,
		timezone: values.timezone,
		mode: values.mode,
		visibility: context.writeVisibility ? values.visibility : null,
		theme: values.theme,
		links: values.links,
		location: values.location,
		locationChanged: context.replaceLocations,
		media: context.media,
		resolveHandle: context.resolveHandle
	});
	if (isNew && context.additionalData) {
		const existing = (record.additionalData ?? {}) as Record<string, unknown>;
		record.additionalData = { ...existing, ...context.additionalData };
	}
	return record;
}

/**
 * Saves the event from one set of values: uploads its cover, builds the record and writes it.
 * Everything it reads is in its arguments, so an edit made while it runs changes nothing it saves.
 *
 * For an existing event, only the fields that changed since the form loaded are written from the
 * form. Every other field is saved as `eventData` has it, which may be newer than what the form
 * loaded.
 */
export async function saveEvent(
	values: EventFormValues,
	context: {
		/** The values the form loaded with, which `values` is compared to. */
		loaded: EventFormValues;
		/** The record being edited, as it is now, or null for a new event. */
		eventData: FlatEventRecord | null;
		rkey: string;
		adapter: Pick<EditorAdapter, 'uploadBlob' | 'putRecord' | 'resolveHandle'>;
		/** False when the editor offers no cover: the event's media stay as they are. */
		images: boolean;
		writeVisibility: boolean;
		additionalData?: Record<string, unknown>;
	}
): Promise<{ uri: string; record: Record<string, unknown> }> {
	const { eventData, rkey, adapter } = context;
	const changed = eventData ? changedFields(context.loaded, values) : [];
	const toSave = eventData
		? // A record that names no timezone keeps the one the form opened with.
			changesOnRecord(values, changed, eventData, { timezone: context.loaded.timezone })
		: values;
	const media = context.images
		? await buildCoverMedia(toSave, {
				eventData,
				rkey,
				uploadBlob: (blob) => adapter.uploadBlob(blob)
			})
		: eventData?.media?.length
			? (eventData.media as Array<Record<string, unknown>>)
			: undefined;
	const record = await valuesToRecord(toSave, {
		eventData,
		media,
		replaceLocations: !eventData || changed.includes('location'),
		writeVisibility: context.writeVisibility,
		additionalData: context.additionalData,
		resolveHandle: (handle) => adapter.resolveHandle(handle)
	});
	const result = await adapter.putRecord({
		collection: 'community.lexicon.calendar.event',
		rkey,
		record
	});
	return { uri: result.uri, record };
}
