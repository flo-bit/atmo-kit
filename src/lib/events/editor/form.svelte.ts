import { changedFields, copyValues, type EventFormValues } from './values.js';

/**
 * The event editor's form: the values it opened with and the values now. The editor binds its
 * inputs to `values` and keeps only UI state of its own, such as open dialogs and error text.
 *
 * This is one model for one form, not a form library. To give another form the same shape, copy
 * this file and write that form's `values.ts`.
 */
export function eventForm(initial: EventFormValues) {
	let loaded = $state.raw(copyValues(initial));
	const values = $state(copyValues(initial));
	const changed = $derived(changedFields(loaded, values));
	return {
		/** The current values. Bind inputs to its fields. */
		values,
		/** The values the form opened with, or was last reset to. Read-only. */
		get loaded() {
			return loaded;
		},
		/** The fields whose saved meaning differs from `loaded`. Empty again once edits are undone. */
		get changed() {
			return changed;
		},
		get dirty() {
			return changed.length > 0;
		},
		/** Back to the loaded values. Given values, those become the loaded values first. */
		reset(next: EventFormValues = loaded) {
			loaded = copyValues(next);
			Object.assign(values, copyValues(next));
		},
		/** Makes these the loaded values, such as once they are saved. The values stay as they are. */
		rebase(next: EventFormValues) {
			loaded = copyValues(next);
		},
		/**
		 * Changes some fields and leaves the loaded values as they are. The editor's visibility is
		 * also a bound prop, so it is set with the editor's `setVisibility`, not here.
		 */
		apply(patch: Partial<EventFormValues>) {
			Object.assign(values, copyValues(patch));
		},
		/** A plain copy of the current values that later edits do not reach. */
		snapshot: (): EventFormValues => copyValues(values)
	};
}

export type EventForm = ReturnType<typeof eventForm>;
