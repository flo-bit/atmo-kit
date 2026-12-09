/**
 * The result of a save (spec §4.3). Declared in `page` because `PageHost.afterSave` receives it;
 * `page-editor/core` re-exports it.
 */
import type { PageTask } from './records.js';

/** A task whose source was unusable: the node kept its link or fallback, the save went on. */
export interface SimplifiedTask {
	task: PageTask;
	/** Short, for people: "The image could not be fetched." */
	reason: string;
}

/**
 * Why a save stopped. Nothing is written for `blocked`, `invalid` and `task`; `conflict` and
 * `write` can follow earlier writes (pages are written before the site record, so the site still
 * shows what it showed before).
 *
 * Decision (E1): spec §4.3 says only `error?`; the kinds are today's `WriteError` kinds plus
 * `blocked` for the new gates (§2.1, §2.7), so the UI can say which gate stopped the save.
 */
export type SaveError =
	| {
			kind: 'blocked';
			/**
			 * `canWrite`: the kill switch is off or rejected. `owner`: `doc.did`, `viewer.did` and
			 * `repo` disagree, or nobody is signed in. `legacy`: legacy records and no
			 * `host.legacy`. `readOnly`: the host has no `putRecord`.
			 */
			reason: 'canWrite' | 'owner' | 'legacy' | 'readOnly';
			message: string;
	  }
	/** A record failed the checks (`validateRecord`, budget, links, SVG, keys, `forbiddenRecords`). */
	| { kind: 'invalid'; message: string; problems: string[] }
	/** A task the page cannot do without failed (PDS unreachable, a drawing not uploaded). */
	| { kind: 'task'; message: string }
	/**
	 * A `swapRecord` failed: the repository changed elsewhere. No per-node merge; the UI offers
	 * Reload (edits kept as per-page drafts) or Overwrite. `pages`: record keys that conflicted;
	 * `site`: the site record did.
	 */
	| { kind: 'conflict'; message: string; pages: string[]; site: boolean }
	/** Any other failed write. `message` is a `PageSaveError`'s message when the host threw one. */
	| { kind: 'write'; message: string };

export interface SaveResult {
	/** AT URIs written, in order: pages, then `site/self`. */
	written: string[];
	/** AT URIs of page records deleted, after the site record. */
	deleted: string[];
	/** Tasks whose source was unusable; their nodes were simplified. */
	simplified: SimplifiedTask[];
	/**
	 * True when the document changed while the save was writing: those edits are not in the
	 * repository yet (today's `hasUnsent`).
	 */
	pending?: boolean;
	/** Absent: the save finished. */
	error?: SaveError;
}
