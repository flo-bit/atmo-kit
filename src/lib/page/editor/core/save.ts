/**
 * The save of a `page.atmo` site (spec §4.3), moved from Blento's `write/save.ts`, in this order:
 *
 * 1. the tasks in `doc.tasks` (`tasks.ts`);
 * 2. the checks of every record that will be written (`recordIssues` from `page`, plus paths and
 *    the menu);
 * 3. the pages, each with `swapRecord`: the CID the editor loaded or last wrote, or "no record";
 * 4. `page.atmo.site/self`, last. Its presence is what makes a site migrated, so a save that
 *    stops anywhere before it leaves the site rendering from its legacy records, and a repeat
 *    writes the same page keys again;
 * 5. deleted pages, after everything that pointed at them is written.
 *
 * Legacy `app.blento.*` records are never read, changed or deleted here. `saveSite` is the
 * pipeline over a `SaveIO`; `saveDocument` (`document-save.ts`) runs it for a `PageHost`, behind
 * the gates.
 */
import { pageIssues, siteIssues, type RecordCheckOptions } from '../../format/check.js';
import type { PageDocument, StoredPage, StoredRecord } from '../../types/records.js';
import { markPaths, navigationProblems, pageProblems } from './paths.js';
import { runTasks, WriteError, type Skipped, type WriteIO } from './tasks.js';

type Data = Record<string, unknown>;

export const SITE = 'page.atmo.site';
export const PAGE = 'page.atmo.page';

export const CHANGED_ELSEWHERE =
	'This page was changed somewhere else. Reload it, then make your changes again.';

export interface RepoIO {
	/** The CID of a record of the owner, or null when there is none. */
	recordCid(collection: string, rkey: string): Promise<string | null>;
	/**
	 * `com.atproto.repo.putRecord`. `swapRecord`: the CID the record must have now; null: there
	 * must be no record. Throws a `WriteError('conflict')` when the repository says otherwise.
	 */
	putRecord(input: {
		collection: string;
		rkey: string;
		record: Data;
		swapRecord: string | null;
	}): Promise<{ uri: string; cid: string }>;
	/**
	 * `com.atproto.repo.deleteRecord` of a `page.atmo.page`, swapped on `swapRecord`. A record that
	 * is already gone is not an error.
	 */
	deleteRecord(input: { collection: string; rkey: string; swapRecord: string }): Promise<void>;
	now(): string;
}

/** Everything the pipeline does outside its own memory. */
export type SaveIO = WriteIO & RepoIO;

export interface SiteSaveResult {
	/** URIs written, in order: pages, then the site. */
	written: string[];
	/** Page records deleted, after the site record. */
	deleted: string[];
	skipped: Skipped[];
}

export interface SaveSiteOptions extends RecordCheckOptions {
	onstep?: (step: string) => void;
	/** Filled as the save goes, so a caller still knows what was written when it throws. */
	progress?: SiteSaveResult;
}

/** A site is migrated (renders from `page.atmo`) once `site/self` is stored. */
export const isMigrated = (doc: PageDocument) => doc.site.cid !== null;

/**
 * What a record looked like at a CID: the body without `updatedAt`. A CID names one body, so this
 * holds for every document that has the record at that CID (another tab, an undo snapshot). It is
 * module-level, so shared by every editor in one JS context (a server too); that never misjudges a
 * record, since two documents cannot hold different bodies under one CID.
 *
 * Decision (E2): keyed by CID, not by record object as in Blento, so it survives the immutable
 * snapshots of the E4 editor.
 */
const stored = new Map<string, string>();
const STORED_MAX = 2000;
const body = (value: unknown) => {
	const { updatedAt: _updatedAt, ...rest } = value as Data;
	void _updatedAt;
	return JSON.stringify(rest);
};
function remember(cid: string, value: unknown) {
	stored.delete(cid);
	if (stored.size >= STORED_MAX) stored.delete(stored.keys().next().value!);
	stored.set(cid, body(value));
}

/**
 * Remembers the stored form of every record that has a CID, so only changed ones are written, and
 * the paths as loaded (`markPaths`). Call it on a document as it was read.
 */
export function markStored(doc: PageDocument): void {
	for (const record of [doc.site, ...doc.pages]) {
		if (record.cid) remember(record.cid, record.value);
	}
	// Paths as stored are kept, even ones a new page could not use (`/blog`, `/event/create`).
	markPaths(doc);
}

const changed = (record: StoredRecord<unknown>) =>
	!record.cid || stored.get(record.cid) !== body(record.value);

/** Whether a record differs from what it was at its CID (or has none): the save would write it. */
export const isChanged = changed;

/**
 * Whether a stored site holds edits the repository does not have: a record that differs from
 * what was last read or sent, or a page deleted here and not yet in the repository. Catches what
 * was edited while a save was writing.
 */
export function hasUnsent(doc: PageDocument): boolean {
	if (!isMigrated(doc)) return false;
	return [doc.site, ...doc.pages].some(changed) || !!doc.deleted?.length;
}

/**
 * Saves `doc` (mutated in place: tasks done, CIDs updated, `deleted` emptied). Throws a
 * `WriteError` when it stops; what it wrote before stays written.
 */
export async function saveSite(
	doc: PageDocument,
	io: SaveIO,
	options: SaveSiteOptions | ((step: string) => void) = {}
): Promise<SiteSaveResult> {
	const {
		onstep,
		progress = { written: [], deleted: [], skipped: [] },
		...checks
	} = typeof options === 'function' ? { onstep: options } : options;
	const { written, deleted, skipped } = progress;
	skipped.push(...(await runTasks(doc, io, onstep)));
	if (doc.tasks.length) {
		throw new WriteError('task', 'Some content could not be prepared for saving.');
	}

	onstep?.('validate');
	const pages = doc.pages.filter(changed);
	const writeSite = changed(doc.site);
	const problems = [
		...pages.flatMap((page) =>
			pageIssues(page.value, doc.did, checks).map((issue) => `page ${page.rkey}: ${issue.message}`)
		),
		...siteIssues(doc.site.value, doc.did).map((issue) => `site: ${issue.message}`)
	];
	const home = String(doc.site.value.home);
	if (!doc.pages.some((page) => `at://${doc.did}/${PAGE}/${page.rkey}` === home)) {
		problems.push('site: the home page is not one of the site’s pages');
	}
	problems.push(...pageProblems(doc), ...navigationProblems(doc));
	if (problems.length) {
		throw new WriteError('invalid', 'This page cannot be saved as it is.', problems);
	}

	const migrated = isMigrated(doc);
	const put = async (collection: string, rkey: string, record: StoredRecord<unknown>) => {
		// A record without a CID must not exist yet. The one exception is a page of a site that is
		// not migrated (checked below): a save that stopped before the site record left it, nothing
		// shows it, and it is overwritten, guarded by the CID it has now. On a migrated site a page
		// this editor holds no CID for was written by someone else, and is never swapped on.
		const leftover = collection === PAGE && !migrated;
		const swapRecord = record.cid ?? (leftover ? await io.recordCid(collection, rkey) : null);
		(record.value as Data).updatedAt = io.now();
		// What is sent, not what the record holds once the write returns: an edit made meanwhile
		// is still a change, written by the next save.
		const sent = structuredClone(record.value) as Data;
		let result: { uri: string; cid: string };
		try {
			result = await io.putRecord({ collection, rkey, record: sent, swapRecord });
		} catch (err) {
			if (err instanceof WriteError && err.kind === 'conflict') err.record ??= { collection, rkey };
			throw err;
		}
		record.cid = result.cid;
		remember(result.cid, sent);
		written.push(result.uri);
	};

	// This editor loaded a site without a site record. If there is one now, another save migrated
	// the site meanwhile, and its pages are the live ones: stop before touching any of them.
	if (!migrated && (await io.recordCid(SITE, 'self')) !== null) {
		throw new WriteError('conflict', CHANGED_ELSEWHERE, [], { collection: SITE, rkey: 'self' });
	}

	onstep?.('write');
	for (const page of pages) await put(PAGE, (page as StoredPage).rkey, page);
	if (writeSite) await put(SITE, 'self', doc.site);

	// Deleted pages go last: the site record and every page that pointed at them are written
	// already, so nothing refers to a missing page at any moment. A page this editor holds no CID
	// for was never stored, except the leftover of an interrupted first save, looked up by key.
	for (const entry of [...(doc.deleted ?? [])]) {
		if (doc.pages.some((page) => page.rkey === entry.rkey)) continue;
		const swapRecord = entry.cid ?? (migrated ? null : await io.recordCid(PAGE, entry.rkey));
		if (swapRecord) {
			onstep?.('delete');
			try {
				await io.deleteRecord({ collection: PAGE, rkey: entry.rkey, swapRecord });
			} catch (err) {
				if (err instanceof WriteError && err.kind === 'conflict') {
					err.record ??= { collection: PAGE, rkey: entry.rkey };
				}
				throw err;
			}
			deleted.push(`at://${doc.did}/${PAGE}/${entry.rkey}`);
		}
		doc.deleted = (doc.deleted ?? []).filter((other) => other !== entry);
	}
	// What is stored now is never refused for its path later (`pageProblems`).
	markPaths(doc);
	return progress;
}
