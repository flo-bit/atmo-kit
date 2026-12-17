import type { EventForm } from './form.svelte.js';
import type { Visibility } from './types.js';
import { changedFields, type EventFormValues } from './values.js';
import {
	applyDraftPatch,
	draftRev,
	peekDraftRev,
	readEventDraft,
	removeEventDraft,
	storedDraftRev,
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
 *
 * The baseline is what the form loaded until a save goes through, and what that save wrote
 * after it: what was saved is not unsaved again, and Discard and undo go back to it.
 */
export function eventDrafts(
	form: EventForm,
	options: {
		/** The storage key, or null to keep no draft. */
		key: string | null;
		/** The version of the event the form loaded; null for a new event. */
		base: string | null;
		/**
		 * A new event's blank values. A new event's draft is taken against them when its loaded
		 * values came from an import, or were saved since, so that the draft holds all of it.
		 */
		blank: EventFormValues;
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
	const isNew = options.base === null;
	let active = $state(key !== null);
	/** The page changed the key; see `detach`. */
	let detached = $state(false);
	/** The loaded values came from an import nothing has saved yet. `replaced` ends it. */
	let imported = options.imported;
	/** The extras the baseline carries: the prefill's, until an import replaces the form. */
	let baseExtras = options.additionalData;
	/** A stored draft from another audience, shown only as an offer until it is answered. */
	let offer = $state.raw<EventDraft | null>(null);
	let notice = $state<{ stale: boolean } | null>(null);
	/** The restored draft had a picked image, which the host has not added again yet. */
	let readd = $state(false);
	let answering = $state(false);
	/** The values of the last save that went through. */
	let saved = $state.raw<EventFormValues | null>(null);
	/** The last sync stored the form as it is. */
	let stored = $state(false);
	let additionalData = $state.raw(options.additionalData);
	/** The event was deleted: there is nothing left to keep. */
	let gone = $state(false);
	/** The rev of the stored draft this editor wrote or restored: the only one it removes. */
	let ownRev: string | null = null;
	/**
	 * The start, end and timezone are kept in the draft even when they match the form's opening
	 * values: an import or a restored draft set them, and the next opening values differ.
	 */
	let pinWhen = false;
	/** The record version of the baseline: as opened, or as last saved. */
	let loadedBase = options.base;
	/** The record version the current changes were made to. */
	let base = options.base;

	const baseline = () => saved ?? form.loaded;
	/** The fields changed against the baseline, but the visibility, which is the page's choice. */
	const edits = () =>
		changedFields(baseline(), form.values).filter((field) => field !== 'visibility');

	/** Removes this editor's own draft, if it is still the stored one, and never once detached. */
	function forget() {
		if (key && ownRev && active) removeEventDraft(key, ownRev, storage);
		ownRev = null;
	}

	/**
	 * Nothing unsaved: no stored draft, no notice, and none of a restored draft's version or
	 * extras, so they don't come back with the next edit.
	 */
	function settle() {
		forget();
		stored = false;
		notice = null;
		readd = false;
		pinWhen = false;
		base = loadedBase;
		additionalData = baseExtras;
	}

	/** The draft to store for `values`, against `reference`. */
	function draftOf(values: EventFormValues, reference: EventFormValues) {
		const patch = toDraftPatch(values, reference);
		if (readd) patch.cover = { kind: 'file' };
		if (pinWhen && values.startsAt) {
			patch.startsAt = values.startsAt;
			patch.endsAt = values.endsAt;
			patch.timezone = values.timezone;
		}
		return {
			// A new version each time, so no other tab holds this one and removes it.
			rev: draftRev(),
			audience: options.audience(),
			base,
			patch,
			...(additionalData ? { additionalData } : {})
		};
	}

	/** Puts a draft onto the loaded values, leaving the visibility as it is. */
	function restore(draft: EventDraft) {
		const { values, readd: missing } = applyDraftPatch(baseline(), draft.patch);
		form.apply(withoutVisibility(values));
		readd = missing;
		// Only a new event's: an existing event's draft never carries the record's own moment back.
		pinWhen = isNew && draft.patch.startsAt !== undefined;
		ownRev = draft.rev;
		base = draft.base;
		if (draft.additionalData) additionalData = draft.additionalData;
		notice = edits().length > 0 || missing ? { stale: draft.base !== options.base } : null;
	}

	return {
		/** Drafts are kept for this editor: the page passed a key. */
		enabled: key !== null,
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
			if (!key || imported) return;
			const draft = readEventDraft(key, storage);
			if (!draft) return;
			if (draft.audience === options.audience()) restore(draft);
			else offer = draft;
		},
		/** Keeps the stored draft in step with the form. Run it in an effect. */
		sync() {
			// Without a key nothing is stored, but extras still go with an import that was undone.
			if (!key && edits().length === 0) additionalData = baseExtras;
			if (!active || offer) return;
			const values = form.snapshot();
			if (readd && values.cover.kind !== baseline().cover.kind) readd = false;
			if (edits().length === 0 && !readd) return settle();
			// A new event's slot opens blank, so its draft holds all of an import or of what was
			// saved. An existing event's holds what differs from the baseline, so it never carries a
			// saved field back over a later change made elsewhere.
			const reference = isNew ? (imported || saved ? options.blank : form.loaded) : baseline();
			const draft = draftOf(values, reference);
			stored = writeEventDraft(key!, draft, storage);
			if (stored) ownRev = draft.rev;
		},
		/**
		 * Restores the offered draft. `ask` asks for its visibility the page's way, and is true only
		 * when that choice still stands and can be made now. Only then, and only when this is still
		 * the same offer on the same attached editor under the same visibility, does anything
		 * change: first the visibility, through `choose`, then the form. Declined or superseded,
		 * the form and the offer stay as they are.
		 */
		async restoreOffer(
			ask: (next: Visibility) => Promise<boolean>,
			choose: (next: Visibility) => void
		) {
			const draft = offer;
			if (!draft || answering || !active) return;
			const from = options.audience();
			answering = true;
			let agreed = false;
			try {
				agreed = await ask(draft.audience);
			} catch {
				// As if declined.
			} finally {
				answering = false;
			}
			if (!agreed || !active || offer !== draft || options.audience() !== from) return;
			offer = null;
			choose(draft.audience);
			restore(draft);
		},
		discardOffer() {
			if (key && offer && active) removeEventDraft(key, offer.rev, storage);
			offer = null;
		},
		/** Back to the baseline, visibility aside, and this editor's stored draft goes. */
		discard() {
			form.apply(withoutVisibility(baseline()));
			settle();
		},
		/**
		 * A save of `values` went through and wrote a record of version `version`. The editor
		 * takes no edits while it saves with drafts on, so the form still shows these values.
		 */
		saved(values: EventFormValues, version: string | null) {
			saved = values;
			// The next save compares against what this one wrote, not what the form opened with,
			// so it does not write this save's fields again over a later change made elsewhere.
			if (key) form.rebase(values);
			loadedBase = isNew ? null : version;
			settle();
		},
		deleted() {
			forget();
			active = false;
			gone = true;
			offer = null;
			notice = null;
			readd = false;
		},
		/**
		 * The version of the draft stored under the key now, when it is not one this editor wrote,
		 * restored or offered: another tab's, or one this editor did not open. Null without one,
		 * and without drafts.
		 */
		foreignRev(): string | null {
			if (!key || !active) return null;
			const rev = peekDraftRev(key, storage);
			return rev && rev !== ownRev && rev !== offer?.rev ? rev : null;
		},
		/** The version of the draft stored under the key now, whoever wrote it, or null. */
		storedRev(): string | null {
			return key && active ? peekDraftRev(key, storage) : null;
		},
		/**
		 * Stores an import that is to replace a new event's form as a whole: `values` as an edit
		 * of `reference`, the blank new event, with `extras` as its `additionalData`. With
		 * `explicitWhen`, the import set the start, end or timezone, which the draft then always
		 * keeps. One write, over whatever was stored, so the draft before it stays until the
		 * import is stored. True when the caller can now put `values` in the form: the import is
		 * stored, there are no drafts here, or storage refused it and holds no draft for the key
		 * either. False when storage refused it and an earlier draft is still stored: then
		 * nothing changed, in storage or here.
		 */
		replace(
			values: EventFormValues,
			reference: EventFormValues,
			extras: Record<string, unknown> | undefined,
			explicitWhen: boolean
		): boolean {
			const prior = { readd, pinWhen, additionalData };
			readd = false;
			pinWhen = explicitWhen;
			additionalData = extras;
			let draft: ReturnType<typeof draftOf> | null = null;
			if (key && active) {
				draft = draftOf(values, reference);
				// Base and audience are those of the form now, which the import keeps.
				draft.base = loadedBase;
				if (!writeEventDraft(key, draft, storage)) {
					if (peekDraftRev(key, storage) !== null) {
						({ readd, pinWhen, additionalData } = prior);
						return false;
					}
					draft = null;
				}
			}
			imported = false;
			baseExtras = undefined;
			offer = null;
			notice = null;
			base = loadedBase;
			stored = draft !== null;
			ownRev = draft?.rev ?? null;
			return true;
		},
		/** The page changed the key: nothing more is read, written or removed. */
		get detached() {
			return detached;
		},
		detach() {
			detached = true;
			active = false;
			offer = null;
			notice = null;
			readd = false;
		},
		/**
		 * The form holds work a replacement would lose: changes against the baseline, imported
		 * values nothing saved yet, a restored or offered draft, a picked image to add again, or a
		 * stored draft this editor does not know, such as one another tab wrote.
		 */
		/** A save went through: the form is no longer a new, unsaved event's. */
		get hasSaved() {
			return saved !== null;
		},
		get holdsWork() {
			return (
				!!offer ||
				!!notice ||
				readd ||
				edits().length > 0 ||
				(!saved && imported) ||
				this.foreignRev() !== null
			);
		},
		/** Leaving the page now would lose changes that no stored draft holds. */
		get unprotected() {
			if (gone) return false;
			// The visibility alone is a choice, not something typed, and the page knows it.
			const pending = edits().length > 0 || (!saved && imported) || readd;
			if (!pending) return false;
			if (!active || offer || !stored || !ownRev || form.values.cover.kind === 'file') return true;
			// Storage can be cleared, or the draft replaced by another tab, since it was written.
			return storedDraftRev(key!, storage) !== ownRev;
		}
	};
}

export type EventDrafts = ReturnType<typeof eventDrafts>;
