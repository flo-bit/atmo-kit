import type { EventForm } from './form.svelte.js';
import type { Visibility } from './types.js';
import { changedFields, type EventFormValues } from './values.js';
import {
	applyDraftPatch,
	draftRev,
	readEventDraft,
	removeEventDraft,
	toDraftPatch,
	writeEventDraft,
	type DraftStorage,
	type EventDraft
} from './draft.js';

/** The visibility is the page's, through the editor's own switch: a draft never sets it. */
function withoutVisibility(values: EventFormValues): Partial<EventFormValues> {
	const fields: Partial<EventFormValues> = { ...values };
	delete fields.visibility;
	return fields;
}

/**
 * The event editor's local draft, over its form. It reads a stored draft once the form has
 * loaded, restores it onto the loaded values or offers it when it was written under another
 * audience, keeps the form's changes stored while they are unsaved, and removes them once they
 * are saved, undone or discarded. Without a key it stores nothing and only says whether leaving
 * the page would lose something.
 */
export function eventDrafts(
	form: EventForm,
	options: {
		/** The storage key, or null to keep no draft. */
		key: string | null;
		/** The version of the event the form loaded; null for a new event. */
		base: string | null;
		/**
		 * What the stored patch is taken against: the loaded values, or a blank form when the
		 * loaded values came from an import, so that a draft of an import holds all of it.
		 */
		reference: () => EventFormValues;
		/** The form was opened with imported values that nothing has saved yet. */
		imported: boolean;
		/** The import's extras, kept with the draft. */
		additionalData?: Record<string, unknown>;
		/** The visibility the form is under now. */
		audience: () => Visibility;
		storage?: DraftStorage | null;
	}
) {
	const { key } = options;
	const storage = options.storage === undefined ? {} : { storage: options.storage };
	let active = $state(key !== null);
	/** A stored draft from another audience, shown only as an offer until it is answered. */
	let offer = $state.raw<EventDraft | null>(null);
	let notice = $state<{ stale: boolean } | null>(null);
	/** The restored draft had a picked image, which the host has not added again yet. */
	let readd = $state(false);
	let answering = $state(false);
	/** The values of the last successful save. */
	let saved = $state.raw<EventFormValues | null>(null);
	/** The last sync stored the form as it is. */
	let stored = $state(false);
	let additionalData = $state.raw(options.additionalData);
	/** The event was deleted: there is nothing left to keep. */
	let gone = $state(false);
	/** The rev of the stored draft this editor wrote or restored: the only one it removes. */
	let ownRev: string | null = null;
	let base = options.base;

	function forget() {
		if (key && ownRev) removeEventDraft(key, ownRev, storage);
		ownRev = null;
	}

	/** Puts a draft onto the loaded values, leaving the visibility as it is. */
	function restore(draft: EventDraft) {
		const { values, readd: missing } = applyDraftPatch(form.loaded, draft.patch);
		form.apply(withoutVisibility(values));
		readd = missing;
		ownRev = draft.rev;
		base = draft.base;
		if (draft.additionalData) additionalData = draft.additionalData;
		const differs = changedFields(form.loaded, form.snapshot()).some((f) => f !== 'visibility');
		notice = differs || missing ? { stale: draft.base !== options.base } : null;
	}

	return {
		get offer() {
			return offer;
		},
		/** Shown after a restore: whether the event changed since the draft was written. */
		get notice() {
			return notice;
		},
		get readd() {
			return readd;
		},
		get answering() {
			return answering;
		},
		get additionalData() {
			return additionalData;
		},
		/**
		 * Reads the stored draft, once the form has loaded. Imported values take its place: the
		 * draft stays stored until the imported form is edited.
		 */
		open() {
			if (!key || options.imported) return;
			const draft = readEventDraft(key, storage);
			if (!draft) return;
			if (draft.audience === options.audience()) restore(draft);
			else offer = draft;
		},
		/** Keeps the stored draft in step with the form. Run it in an effect. */
		sync() {
			if (!active || offer) return;
			const values = form.snapshot();
			const audience = options.audience();
			if (readd && values.cover.kind !== form.loaded.cover.kind) readd = false;
			// Against the last save, once there was one: what it saved is no longer unsaved.
			const since = saved ? changedFields(saved, values) : form.changed;
			const edited = since.some((field) => field !== 'visibility') || readd;
			if (!edited) {
				forget();
				stored = false;
				notice = null;
				return;
			}
			const patch = toDraftPatch(values, options.reference());
			if (readd) patch.cover = { kind: 'file' };
			// A new version each time, so no other tab holds this one and removes it.
			const rev = draftRev();
			stored = writeEventDraft(
				key!,
				{ rev, audience, base, patch, ...(additionalData ? { additionalData } : {}) },
				storage
			);
			if (stored) ownRev = rev;
		},
		/**
		 * Restores the offered draft once the visibility is its audience. `choose` asks for the
		 * switch, the page's way; declined, the form and the offer stay as they are.
		 */
		async restoreOffer(choose: (next: Visibility) => boolean | Promise<boolean>) {
			const draft = offer;
			if (!draft || answering) return;
			answering = true;
			let agreed = false;
			try {
				agreed = await choose(draft.audience);
			} catch {
				// As if declined.
			} finally {
				answering = false;
			}
			if (!agreed || offer !== draft || options.audience() !== draft.audience) return;
			offer = null;
			restore(draft);
		},
		discardOffer() {
			if (key && offer) removeEventDraft(key, offer.rev, storage);
			offer = null;
		},
		/** Back to the loaded values, visibility aside, and the stored draft goes. */
		discard() {
			form.apply(withoutVisibility(form.loaded));
			forget();
			notice = null;
			readd = false;
			base = options.base;
			additionalData = options.additionalData;
		},
		/** A save of these values went through. */
		saved(values: EventFormValues) {
			saved = values;
			notice = null;
			readd = false;
			// Edits made while it was saving are still unsaved, and stay stored.
			if (changedFields(values, form.snapshot()).length === 0) forget();
		},
		deleted() {
			if (key) removeEventDraft(key, undefined, storage);
			ownRev = null;
			active = false;
			gone = true;
			offer = null;
			notice = null;
		},
		/** The page changed the key: nothing more is read, written or removed. */
		detach() {
			active = false;
			offer = null;
			notice = null;
		},
		/** Leaving the page now would lose changes that no stored draft holds. */
		get unprotected() {
			if (gone) return false;
			const values = form.values;
			// The visibility alone is a choice, not something typed, and the page knows it.
			const since = saved ? changedFields(saved, values) : form.changed;
			const pending =
				since.some((field) => field !== 'visibility') || (!saved && options.imported) || readd;
			if (!pending) return false;
			return !(active && !offer && stored && values.cover.kind !== 'file');
		}
	};
}

export type EventDrafts = ReturnType<typeof eventDrafts>;
