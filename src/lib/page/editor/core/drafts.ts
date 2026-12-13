/**
 * Drafts and conflicts (spec §4.3, E4e).
 *
 * - **Drafts** survive a reload, per device, through `host.drafts`. One draft per page (and one
 *   for the site record), keyed by `did` and record key, holding the **base CID** the edits
 *   started from and the **commands** that made them, plus the resulting value for display.
 * - **Opening:** a draft whose base CID still matches the stored record is applied (its commands
 *   replayed, or its value restored). A draft whose base no longer matches is **stale**: the page
 *   opens as stored, and the draft is offered for "Reapply your changes".
 * - **A failed swap** (conflict) offers two choices, no per-node merge:
 *   - **Reload:** the edits are kept as per-page drafts; the site is read again; each page with a
 *     draft offers Reapply, which replays the page's commands onto the new version. A command whose
 *     target is gone is dropped and listed.
 *   - **Overwrite:** saves again with `swapRecord` set to the CIDs just read.
 *
 * Commands are what is stored, not a merge: a reapplied draft is the same edits on the new
 * version, and anything it can't find is reported, never guessed.
 */
import type { DraftStore, PageHost } from '../../types/host.js';
import type { PageDocument, SiteRecord, PageRecordValue } from '../../types/records.js';
import type { SaveResult } from '../../types/save.js';
import { applyCommand, type CommandContext } from './commands.js';
import type { CorePageEditor } from './editor.js';
import type { CommandCall, CommandName } from './types.js';

type Data = Record<string, unknown>;

const SITE = 'page.atmo.site';
const PAGE = 'page.atmo.page';
const VERSION = 1;

/** What one record's draft holds. */
export interface RecordDraft {
	v: typeof VERSION;
	did: string;
	/** `page.atmo.page` record key, or `self` for the site record. */
	rkey: string;
	collection: typeof SITE | typeof PAGE;
	/** The CID the edits started from; null for a record that was not stored yet. */
	base: string | null;
	/** The commands that made the edits, in order. Replayed by Reapply. */
	calls: CommandCall[];
	/** The record as the edits left it (a page that is new has nothing to replay onto). */
	value: Data;
	/** Identifies the exact write a save or undo can retire. Older v1 drafts omit it. */
	revision?: string;
	/** ISO time of the last edit. */
	at: string;
}

/** The key a draft is stored under. */
export const draftKey = (did: string, collection: string, rkey: string) =>
	`page.atmo.draft:${did}:${collection === SITE ? 'site' : 'page'}:${rkey}`;

/** The draft index: which drafts exist for a site (the store has no listing). */
const indexKey = (did: string) => `page.atmo.draft:${did}:index`;

/** The record(s) a command touches, for filing it with the right draft. */
export function recordsOf(call: CommandCall): { collection: string; rkey: string }[] {
	const args = call.args as Data;
	switch (call.name as CommandName) {
		case 'setHome':
		case 'setNavigation':
		case 'setSite':
			return [{ collection: SITE, rkey: 'self' }];
		case 'setTheme':
			return [
				typeof args.page === 'string'
					? { collection: PAGE, rkey: args.page }
					: { collection: SITE, rkey: 'self' }
			];
		case 'addPage':
		case 'removePage':
		case 'restorePage':
		case 'setPage':
			return [{ collection: PAGE, rkey: String(args.rkey) }];
		case 'moveNode':
			return [
				{ collection: PAGE, rkey: String(args.page) },
				...(typeof args.toPage === 'string' && args.toPage !== args.page
					? [{ collection: PAGE, rkey: args.toPage }]
					: [])
			];
		default:
			return [{ collection: PAGE, rkey: String(args.page) }];
	}
}

/**
 * Keeps per-record drafts in `host.drafts` while the person edits, and clears them when a save
 * stores the records. Pass `track` as `createPageEditor`'s `onCommand`.
 */
export interface DraftKeeper {
	/** Records a command that applied (`createPageEditor({ onCommand: keeper.track })`). */
	track(call: CommandCall, doc: PageDocument): void;
	/** Writes pending drafts to the store; resolves when written. */
	flush(): Promise<void>;
	/** After a save: drops drafts of records now stored (base = the saved CID, value unchanged). */
	saved(doc: PageDocument): Promise<void>;
	/** Every draft of this site in the store. */
	list(): Promise<RecordDraft[]>;
	/** Forgets one draft. With an expected draft, never retire a newer revision. */
	discard(collection: string, rkey: string, expected?: RecordDraft): Promise<void>;
	/** New bases after a reload: drafts made from here on start from these CIDs. */
	rebase(doc: PageDocument): void;
}

/** A `DraftStore` in memory: drafts survive a Reload in this editor, not a page reload. */
export function memoryDraftStore(): DraftStore {
	const data = new Map<string, unknown>();
	return {
		get: async (key) => structuredClone(data.get(key)),
		set: async (key, value) => void data.set(key, structuredClone(value)),
		delete: async (key) => void data.delete(key)
	};
}

export function createDraftKeeper(
	given: DraftStore | undefined,
	start: PageDocument,
	opts: { now?: () => string } = {}
): DraftKeeper {
	return editorDrafts(given, start, opts);
}

/** Extra history operations are internal to the editor, not required of host implementations. */
export function editorDrafts(
	given: DraftStore | undefined,
	start: PageDocument,
	opts: { now?: () => string } = {}
) {
	// Without `host.drafts`, drafts are kept in memory so a Reload after a conflict keeps the edits.
	const store: DraftStore = given ?? memoryDraftStore();
	const now = opts.now ?? (() => new Date().toISOString());
	const did = start.did;
	/** Base CIDs as loaded; a record's base never changes while its draft is open. */
	const bases = new Map<string, string | null>();
	const keyOf = (collection: string, rkey: string) => `${collection}/${rkey}`;
	const baseOf = (doc: PageDocument, collection: string, rkey: string): string | null => {
		const key = keyOf(collection, rkey);
		if (!bases.has(key)) {
			bases.set(
				key,
				collection === SITE ? doc.site.cid : (doc.pages.find((p) => p.rkey === rkey)?.cid ?? null)
			);
		}
		return bases.get(key)!;
	};
	for (const page of start.pages) baseOf(start, PAGE, page.rkey);
	baseOf(start, SITE, 'self');

	// Active is the committed command log since the base, independent of both the undo
	// limit and the timing of IndexedDB writes. Pending contains only changed records.
	const active = new Map<string, RecordDraft>();
	const pending = new Map<string, { draft?: RecordDraft; expected?: string; append?: boolean }>();
	let writing: Promise<void> = Promise.resolve();
	let scheduled = false;
	const setBases = (doc: PageDocument) => {
		bases.clear();
		for (const page of doc.pages) bases.set(keyOf(PAGE, page.rkey), page.cid);
		bases.set(keyOf(SITE, 'self'), doc.site.cid);
	};

	const read = async <T>(key: string): Promise<T | undefined> => {
		try {
			return (await store?.get(key)) as T | undefined;
		} catch {
			return undefined;
		}
	};

	async function writeIndex(add: string[], remove: string[]) {
		if (!store) return;
		const index = new Set((await read<string[]>(indexKey(did))) ?? []);
		for (const key of add) index.add(key);
		for (const key of remove) index.delete(key);
		await store.set(indexKey(did), [...index]);
	}

	function update(
		doc: PageDocument,
		collection: string,
		rkey: string,
		calls: CommandCall[],
		expected?: string,
		append = false
	) {
		const key = draftKey(did, collection, rkey);
		if (!calls.length) {
			active.delete(key);
			pending.set(key, { expected });
		} else {
			const record = collection === SITE ? doc.site : doc.pages.find((page) => page.rkey === rkey);
			const draft: RecordDraft = {
				v: VERSION,
				did,
				rkey,
				collection: collection as RecordDraft['collection'],
				base: baseOf(doc, collection, rkey),
				calls,
				value: (record?.value ?? null) as unknown as Data,
				revision: crypto.randomUUID(),
				at: now()
			};
			active.set(key, draft);
			pending.set(key, { draft, expected, append });
		}
		if (!scheduled) {
			scheduled = true;
			queueMicrotask(() => {
				scheduled = false;
				void keeper.flush();
			});
		}
	}

	function record(calls: CommandCall[], doc: PageDocument, opposite: CommandCall[] = []) {
		// Undo/redo normally retract the opposite step. Across a save the opposite is
		// already part of the stored base, so the inverse becomes a new edit instead.
		// Queue any earlier write first, so even two synchronous Undos compare with
		// the revision immediately preceding each, not a never-written revision.
		if (opposite.length) void keeper.flush();
		const touched = new Map<
			string,
			{ collection: string; rkey: string; add: CommandCall[]; remove: CommandCall[] }
		>();
		for (const [direction, steps] of [
			['add', calls],
			['remove', opposite]
		] as const) {
			for (const call of steps) {
				for (const ref of recordsOf(call)) {
					const key = draftKey(did, ref.collection, ref.rkey);
					const item = touched.get(key) ?? { ...ref, add: [], remove: [] };
					item[direction].push(call);
					touched.set(key, item);
				}
			}
		}
		for (const [key, { collection, rkey, add, remove }] of touched) {
			const prior = active.get(key);
			const log = prior?.calls ?? [];
			const offset = log.length - remove.length;
			const retract = remove.length > 0 && remove.every((call, i) => log[offset + i] === call);
			update(
				doc,
				collection,
				rkey,
				retract ? log.slice(0, offset) : [...log, ...add],
				retract ? prior?.revision : undefined
			);
		}
	}

	// A successful save acknowledges a prefix, NOT the post-task record body: a
	// temporary upload URL becomes a blob, and more edits can arrive during the write.
	function checkpoint() {
		const saving = new Map(active);
		return (saved: PageDocument, current: PageDocument) => {
			void keeper.flush();
			setBases(saved);
			for (const [key, draft] of active) {
				const prefix = saving.get(key)?.calls.length ?? 0;
				update(current, draft.collection, draft.rkey, draft.calls.slice(prefix), draft.revision);
			}
			return keeper.flush();
		};
	}

	const keeper: DraftKeeper = {
		rebase(doc) {
			setBases(doc);
			pending.clear();
			active.clear();
		},
		track(call, doc) {
			// Standalone callers can append to a draft from a previous session. The
			// editor instead restores its full history through record() above.
			for (const { collection, rkey } of recordsOf(call)) {
				const key = draftKey(did, collection, rkey);
				update(
					doc,
					collection,
					rkey,
					[...(pending.get(key)?.draft?.calls ?? []), structuredClone(call)],
					undefined,
					true
				);
			}
		},
		async flush() {
			if (!store || !pending.size) return writing;
			const batch = [...pending.entries()];
			writing = writing.then(async () => {
				const add: string[] = [],
					remove: string[] = [];
				for (const [key, { draft, expected, append }] of batch) {
					const stored = expected || append ? await read<RecordDraft>(key) : undefined;
					if (expected && stored?.revision !== expected) continue;
					if (!draft) {
						if (expected) {
							await store.delete(key);
							remove.push(key);
						}
						continue;
					}
					const calls =
						append && stored && stored.base === draft.base
							? mergeCalls(stored.calls, draft.calls)
							: draft.calls;
					await store.set(key, { ...draft, calls });
					add.push(key);
				}
				if (add.length || remove.length) await writeIndex(add, remove);
			});
			pending.clear();
			return writing;
		},
		async saved(doc) {
			void keeper.flush();
			setBases(doc);
			for (const draft of active.values()) {
				const record =
					draft.collection === SITE ? doc.site : doc.pages.find((page) => page.rkey === draft.rkey);
				if (!record || sameBody(record.value, draft.value))
					update(doc, draft.collection, draft.rkey, [], draft.revision);
			}
			await keeper.flush();
		},
		async list() {
			await keeper.flush();
			const out: RecordDraft[] = [];
			for (const key of (await read<string[]>(indexKey(did))) ?? []) {
				const draft = await read<RecordDraft>(key);
				if (draft?.v === VERSION && draft.did === did) out.push(draft);
			}
			return out;
		},
		async discard(collection, rkey, expected) {
			const key = draftKey(did, collection, rkey);
			void keeper.flush();
			if (expected && active.has(key)) return writing;
			active.delete(key);
			writing = writing.then(async () => {
				if (expected && !sameRevision(await read<RecordDraft>(key), expected)) return;
				await store.delete(key);
				await writeIndex([], [key]);
			});
			return writing;
		}
	};
	return { ...keeper, record, checkpoint };
}

function sameRevision(stored: RecordDraft | undefined, expected: RecordDraft) {
	if (!stored) return false;
	return expected.revision
		? stored.revision === expected.revision
		: !stored.revision &&
				stored.base === expected.base &&
				stored.at === expected.at &&
				JSON.stringify(stored.calls) === JSON.stringify(expected.calls);
}

/** Same record body, `updatedAt` aside (the save stamps it). */
function sameBody(a: unknown, b: unknown): boolean {
	const strip = (value: unknown) => {
		const { updatedAt: _u, ...rest } = (value ?? {}) as Data;
		void _u;
		return JSON.stringify(rest);
	};
	return strip(a) === strip(b);
}

/** Calls of two sessions on the same base, the later appended. */
const mergeCalls = (earlier: CommandCall[], later: CommandCall[]) =>
	later.length >= earlier.length &&
	JSON.stringify(later.slice(0, earlier.length)) === JSON.stringify(earlier)
		? later
		: [...earlier, ...later];

// ---------------------------------------------------------------------------------------------
// Opening with drafts

export interface DraftState {
	/** The document with every current draft applied. */
	doc: PageDocument;
	/** Drafts applied: their base matched the stored record. */
	applied: RecordDraft[];
	/** Drafts whose base no longer matches: offered as "Reapply your changes". */
	stale: RecordDraft[];
}

/** A move is filed on both pages. Restore all pages it connects together or none:
 * recording just the source's move would overwrite the destination's unresolved log. */
function linkedGroups(did: string, drafts: readonly RecordDraft[]) {
	const remaining = new Set(drafts.filter((d) => d.did === did));
	const pages = new Map(
		[...remaining].filter((d) => d.collection === PAGE).map((d) => [d.rkey, d])
	);
	const groups: RecordDraft[][] = [];
	for (const first of remaining) {
		const group = [first];
		remaining.delete(first);
		for (const draft of group) {
			for (const call of draft.calls) {
				if (call.name !== 'moveNode' || !call.args.toPage) continue;
				for (const key of [call.args.page, call.args.toPage]) {
					const other = pages.get(key);
					if (other && remaining.delete(other)) group.push(other);
				}
			}
		}
		groups.push(group);
	}
	return groups;
}

/** Each log is ordered. A shared move can run once both logs reach it, regardless
 * of index order. An incomplete pair is not safe to guess at after a partial write. */
function orderedCalls(group: RecordDraft[]): CommandCall[] | undefined {
	const cursors = new Map(group.map((d) => [d.rkey, { calls: d.calls, index: 0 }]));
	const ordered: CommandCall[] = [];
	while (cursors.size) {
		const before = ordered.length;
		for (const [key, cursor] of cursors) {
			while (cursor.index < cursor.calls.length) {
				const call = cursor.calls[cursor.index];
				if (call.name === 'moveNode' && call.args.toPage && call.args.toPage !== call.args.page) {
					const peer = cursors.get(key === call.args.page ? call.args.toPage : call.args.page);
					if (!peer || JSON.stringify(peer.calls[peer.index]) !== JSON.stringify(call)) break;
					peer.index++;
				}
				ordered.push(call);
				cursor.index++;
			}
			if (cursor.index === cursor.calls.length) cursors.delete(key);
		}
		if (cursors.size && ordered.length === before) return undefined;
	}
	return ordered;
}

function restore(
	doc: PageDocument,
	drafts: readonly RecordDraft[],
	editor?: CorePageEditor
): DraftState {
	let current = doc;
	const applied: RecordDraft[] = [];
	const stale: RecordDraft[] = [];
	for (const group of linkedGroups(doc.did, drafts)) {
		const matches = group.every((d) => {
			const record =
				d.collection === SITE ? doc.site : doc.pages.find((page) => page.rkey === d.rkey);
			return (record?.cid ?? null) === d.base;
		});
		const calls = matches ? orderedCalls(group) : undefined;
		const result = calls && replay(current, calls, undefined, editor?.context);
		if (!result || result.dropped.length) {
			stale.push(...group);
			continue;
		}
		if (result.applied.length) editor?.runAll(result.applied);
		current = editor?.get().doc ?? result.doc;
		applied.push(...group);
	}
	return { doc: current, applied, stale };
}

/** Preview draft restoration without changing an editor or its stored drafts. */
export function openWithDrafts(doc: PageDocument, drafts: readonly RecordDraft[]): DraftState {
	return restore(doc, drafts);
}

/** Replays a draft's calls; calls that no longer apply are dropped and listed. */
export function replay(
	doc: PageDocument,
	calls: readonly CommandCall[],
	draft?: Pick<RecordDraft, 'collection' | 'rkey'>,
	context?: CommandContext
): { doc: PageDocument; applied: CommandCall[]; dropped: { call: CommandCall; reason: string }[] } {
	let current = doc;
	const applied: CommandCall[] = [];
	const dropped: { call: CommandCall; reason: string }[] = [];
	for (const call of calls) {
		// A call filed with several records (a move across pages) runs once, with the first.
		if (draft) {
			const first = recordsOf(call)[0];
			if (first.collection !== draft.collection || first.rkey !== draft.rkey) continue;
		}
		const outcome = applyCommand(current, call.name, call.args as never, context);
		if ('error' in outcome) {
			dropped.push({ call, reason: outcome.error.message });
			continue;
		}
		current = outcome.doc;
		applied.push(call);
	}
	return { doc: current, applied, dropped };
}

// ---------------------------------------------------------------------------------------------
// Conflicts

/** What Reapply did on one page: the commands that went in and the ones whose target was gone. */
export interface ReapplyResult {
	applied: CommandCall[];
	dropped: { call: CommandCall; reason: string }[];
}

/**
 * Reapplies a stale draft onto the editor's current document, as one undo step, then forgets the
 * draft. Commands whose target is gone are dropped and listed (spec §4.3 risk 8: a merge in
 * disguise, so it reports instead of guessing).
 */
export async function reapplyDraft(
	editor: CorePageEditor,
	keeper: DraftKeeper,
	draft: RecordDraft
): Promise<ReapplyResult> {
	let group = [draft];
	if (draft.calls.some((call) => recordsOf(call).length > 1)) {
		// Hosts may call Reapply once per stale record. A previous group member
		// may have already applied this revision and replaced both logs.
		const groups = linkedGroups(editor.get().doc.did, await keeper.list());
		const linked = groups.find((g) =>
			g.some(
				(d) => d.collection === draft.collection && d.rkey === draft.rkey && sameRevision(d, draft)
			)
		);
		if (!linked) return { applied: [], dropped: [] };
		group = linked;
	}
	const calls = orderedCalls(group);
	if (!calls)
		return {
			applied: [],
			dropped: draft.calls.map((call) => ({
				call,
				reason: 'The other page of this move is missing.'
			}))
		};
	const result = replay(editor.get().doc, calls, undefined, editor.context);
	// Linked logs are all-or-nothing. Even a successful move could target the
	// wrong card if an earlier insert failed because the id was already taken.
	if (group.length > 1 && result.dropped.length) {
		return {
			applied: [],
			dropped: calls.map((call) => ({
				call,
				reason: 'Linked page edits could not be reapplied together.'
			}))
		};
	}
	if (result.applied.length) editor.runAll(result.applied);
	// Successful edits have fresh revisions. Retire only old logs, including
	// commands already reflected in the remote record (no history entry).
	for (const item of group) await keeper.discard(item.collection, item.rkey, item);
	return result;
}

/** The CIDs to swap on for Overwrite: what the repository holds now, for every record the save writes. */
export async function currentCids(
	host: Pick<PageHost, 'repo'>,
	doc: PageDocument
): Promise<Record<string, string | null>> {
	const out: Record<string, string | null> = {};
	const read = async (collection: string, rkey: string) =>
		(await host.repo.getRecord(doc.did, collection, rkey))?.cid ?? null;
	out[`${SITE}/self`] = await read(SITE, 'self');
	for (const page of doc.pages) out[`${PAGE}/${page.rkey}`] = await read(PAGE, page.rkey);
	for (const gone of doc.deleted) out[`${PAGE}/${gone.rkey}`] = await read(PAGE, gone.rkey);
	return out;
}

/**
 * **Overwrite:** saves the editor's document over whatever the repository has now: reads the
 * current CIDs and swaps on them. Replaces the other version; never merges.
 */
export async function overwrite(editor: CorePageEditor): Promise<SaveResult> {
	const swapTo = await currentCids(editor.host, editor.get().doc);
	return editor.saveWith({ swapTo });
}

/**
 * Applies the drafts that are still on their base to the editor's document, through `runAll` (so
 * they are unsaved edits, and undoable), and returns the stale ones for Reapply.
 */
export function applyDrafts(
	editor: CorePageEditor,
	drafts: readonly RecordDraft[]
): { applied: RecordDraft[]; stale: RecordDraft[] } {
	const { applied, stale } = restore(editor.get().doc, drafts, editor);
	return { applied, stale };
}

/**
 * **Reload:** keeps the edits as per-page drafts, reads the site again (`load`), opens it in the
 * editor, and applies the drafts that are still on their base. Drafts whose base changed come back
 * as `stale`, to offer Reapply page by page.
 */
export async function reload(
	editor: CorePageEditor,
	keeper: DraftKeeper,
	load: () => Promise<PageDocument>
): Promise<{ applied: RecordDraft[]; stale: RecordDraft[] }> {
	await keeper.flush();
	const drafts = await keeper.list();
	const fresh = await load();
	keeper.rebase(fresh);
	editor.reset(fresh);
	return applyDrafts(editor, drafts);
}

export type { SiteRecord, PageRecordValue };
