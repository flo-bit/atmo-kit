/**
 * `createPageEditor(host, doc)`: the headless editor (spec §4.1, §4.2). Plain TypeScript, no runes:
 * a snapshot per change and `subscribe`; `page-editor` wraps it in `$state.raw`.
 *
 * - Every change is a command (`run`), recorded with its inverse; `undo`/`redo` replay them.
 * - `transaction()` groups commands into one history entry; a transaction with the `key` of the
 *   last committed one, within `coalesceMs`, joins its entry (typing).
 * - Undo restores pending tasks with their nodes (the inverses carry them).
 * - While a save writes, undo, redo and saving again are off (#392 B1); edits go on, and stay
 *   unsaved (`dirty`) until the next save.
 */
import type { PageHost } from '../../types/host.js';
import type { PageDocument, PageNode } from '../../types/records.js';
import type { SaveResult } from '../../types/save.js';
import { freeId as freeNodeId } from '../../format/builders.js';
import { matchCoreCard } from '../../cards/pure/cards.js';
import { applyCalls, applyCommand, type CommandContext } from './commands.js';
import { pageOf } from './doc.js';
import { fixGridFor } from './grid.js';
import { saveDocument, writeBlock, type SaveDocumentOptions } from './document-save.js';
import { hasUnsent, isMigrated, markStored } from './save.js';
import {
	applyDrafts,
	editorDrafts,
	overwrite as overwriteWith,
	reapplyDraft,
	reload as reloadWith,
	type DraftKeeper,
	type ReapplyResult,
	type RecordDraft
} from './drafts.js';
import type {
	CommandCall,
	CommandName,
	CommandOutcome,
	Commands,
	EditorSnapshot,
	HistoryEntry,
	PageEditor,
	Selection,
	Transaction
} from './types.js';

export interface PageEditorOptions {
	/** Card types for `editCard` and levels. Default: the host's registry, else the core pack. */
	cards?: CommandContext['cards'];
	/**
	 * Collision fixing and mirroring after `setCell`. Default: `fixGridFor()` (Blento's grid
	 * behaviour); `null` turns it off.
	 */
	fixGrid?: CommandContext['fixGrid'] | null;
	/** Milliseconds within which a transaction with the same key joins the last entry. Default 1500. */
	coalesceMs?: number;
	/** The clock, for coalescing. Default `Date.now`. */
	now?: () => number;
	/** History entries kept. Default 200. */
	historyLimit?: number;
	/** Passed to every `saveDocument` (a handle resolver, a test clock). */
	save?: Omit<SaveDocumentOptions, 'swapTo'>;
	/**
	 * Called with each command that applied, after the snapshot changed (drafts record these to
	 * reapply after a conflict, E4e).
	 */
	onCommand?(call: CommandCall, doc: PageDocument): void;
}

/** The editor object, plus what E4b–E4e build on. */
export interface CorePageEditor extends PageEditor {
	/** The command context (card types, grid fixing). */
	readonly context: CommandContext;
	/** Replaces the document (after a reload): history and selection are cleared. */
	reset(doc: PageDocument): void;
	/** Applies calls as one history entry (paste, reapplied drafts). Stops at the first failure. */
	runAll(calls: readonly CommandCall[]): { applied: CommandCall[]; failed: CommandCall[] };
	/** Saves with explicit swap targets (Overwrite after a conflict). */
	saveWith(options: SaveDocumentOptions): Promise<SaveResult>;
	/** Whether the host lets this viewer save (checked on open and before each save). */
	refreshWritable(): Promise<boolean>;
	/** Per-page drafts in `host.drafts` (E4e). Without it they are kept in memory: they survive a Reload, not a page reload. */
	readonly drafts: DraftKeeper;
	/** After a conflict: save over the other version, swapping on the CIDs the repository has now. */
	overwrite(): Promise<SaveResult>;
	/**
	 * After a conflict: keep the edits as drafts, read the site again with `load`, and apply the
	 * drafts still on their base. Returns the stale ones, to offer "Reapply your changes".
	 */
	reload(
		load: () => Promise<PageDocument>
	): Promise<{ applied: RecordDraft[]; stale: RecordDraft[] }>;
	/** Replays a stale draft onto the current version as one undo step; lists what was dropped. */
	reapply(draft: RecordDraft): Promise<ReapplyResult>;
	/**
	 * On open: applies this site's drafts that are still on their base (as unsaved, undoable edits)
	 * and returns the stale ones, to offer "Reapply your changes".
	 */
	restoreDrafts(): Promise<{ applied: RecordDraft[]; stale: RecordDraft[] }>;
}

/** The card types of a host registry as the commands need them. */
function cardsOf(host: PageHost): CommandContext['cards'] {
	const registry = host.cards;
	if (!registry || !registry.types.length) {
		return { match: (node) => matchCoreCard(node) };
	}
	return {
		match: (node) => {
			const found = registry.match(node);
			return found.type ?? undefined;
		},
		byType: (type) => registry.byType(type)
	};
}

export function createPageEditor(
	host: PageHost,
	initial: PageDocument,
	options: PageEditorOptions = {}
): CorePageEditor {
	const context: CommandContext = {
		cards: options.cards ?? cardsOf(host),
		...(options.fixGrid !== null ? { fixGrid: options.fixGrid ?? fixGridFor() } : {})
	};
	const coalesceMs = options.coalesceMs ?? 1500;
	const clock = options.now ?? (() => Date.now());
	const limit = options.historyLimit ?? 200;

	let doc = initial;
	/** The document as last saved or loaded; `dirty` compares against it. */
	let base = initial;
	markStored(initial);
	let selection: Selection | null = null;
	let undoStack: HistoryEntry[] = [];
	let redoStack: HistoryEntry[] = [];
	let saving = false;
	let writable = false;
	let lastSave: SaveResult | undefined;
	let last: { key?: string; at: number } | null = null;
	const listeners = new Set<(snapshot: EditorSnapshot) => void>();

	const keeper = editorDrafts(host.drafts, initial);

	let snapshot = make();
	function make(): EditorSnapshot {
		return Object.freeze({
			doc,
			selection,
			canUndo: !saving && undoStack.length > 0,
			canRedo: !saving && redoStack.length > 0,
			saving,
			dirty: !sameDocument(doc, base) || (isMigrated(doc) && hasUnsent(doc)),
			writable,
			...(lastSave ? { lastSave } : {})
		});
	}
	function emit() {
		snapshot = make();
		for (const listener of [...listeners]) listener(snapshot);
	}

	/** Selection after a change: nodes that are gone leave it. */
	function keepSelection() {
		if (!selection) return;
		const page = pageOf(doc, selection.page);
		if (!page) {
			selection = null;
			return;
		}
		const ids = new Set<string>();
		const walk = (nodes: PageNode[]) => {
			for (const node of nodes) {
				ids.add(node.id);
				if (Array.isArray(node.children)) walk(node.children as PageNode[]);
			}
		};
		walk((page.value.sections ?? []) as PageNode[]);
		const nodes = selection.nodes.filter((id) => ids.has(id));
		const focus = selection.focus && ids.has(selection.focus.node) ? selection.focus : undefined;
		if (nodes.length !== selection.nodes.length || focus !== selection.focus) {
			selection = { page: selection.page, nodes, ...(focus ? { focus } : {}) };
		}
	}

	function push(entry: HistoryEntry, key?: string) {
		keeper.record(entry.redo, doc);
		const now = clock();
		const top = undoStack.at(-1);
		if (key && top && last?.key === key && now - last.at <= coalesceMs) {
			// Joins the last entry: its undo runs this one's undo first.
			undoStack[undoStack.length - 1] = {
				undo: [...entry.undo, ...top.undo],
				redo: [...top.redo, ...entry.redo],
				selection: top.selection
			};
		} else {
			undoStack = [...undoStack, entry].slice(-limit);
		}
		last = { key, at: now };
		redoStack = [];
	}

	/** Commands applied while a save writes, replayed onto the saved document when it returns. */
	let during: CommandCall[] = [];
	/** The call `apply` last recorded in `during`, so a cancelled transaction can take it out. */
	let lastCall: CommandCall | undefined;

	function apply<K extends CommandName>(name: K, args: Commands[K]): CommandOutcome {
		const outcome = applyCommand(doc, name, args, context);
		if ('error' in outcome) return outcome;
		if (outcome.doc !== doc) {
			doc = outcome.doc;
			if (saving) during.push((lastCall = { name, args } as CommandCall));
			else lastCall = undefined;
			options.onCommand?.({ name, args } as CommandCall, doc);
		}
		return outcome;
	}

	const editor: CorePageEditor = {
		host,
		context,
		get: () => snapshot,
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		run(name, args) {
			const before = selection;
			const outcome = apply(name, args);
			if ('error' in outcome) return outcome;
			if (outcome.inverse.length) {
				push({ undo: outcome.inverse, redo: [{ name, args } as CommandCall], selection: before });
				last = null;
			}
			keepSelection();
			emit();
			return outcome;
		},
		runAll(calls) {
			const before = selection;
			const applied: CommandCall[] = [];
			const changed: CommandCall[] = [];
			const failed: CommandCall[] = [];
			let undo: CommandCall[] = [];
			for (const entry of calls) {
				const outcome = apply(entry.name, entry.args as never);
				if ('error' in outcome) {
					failed.push(entry);
					continue;
				}
				applied.push(entry);
				if (outcome.inverse.length) changed.push(entry);
				undo = [...outcome.inverse, ...undo];
			}
			if (undo.length) {
				push({ undo, redo: changed, selection: before });
				last = null;
			}
			keepSelection();
			emit();
			return { applied, failed };
		},
		transaction(opts = {}): Transaction {
			const before = selection;
			const start = doc;
			let undo: CommandCall[] = [];
			const redo: CommandCall[] = [];
			const recorded: CommandCall[] = [];
			let open = true;
			return {
				run(name, args) {
					if (!open) return { error: { code: 'invalid', message: 'The transaction is over.' } };
					const outcome = apply(name, args);
					if ('error' in outcome) return outcome;
					if (outcome.inverse.length) {
						undo = [...outcome.inverse, ...undo];
						redo.push({ name, args } as CommandCall);
						if (lastCall) recorded.push(lastCall);
					}
					keepSelection();
					emit();
					return outcome;
				},
				commit() {
					if (!open) return;
					open = false;
					if (undo.length) push({ undo, redo, selection: before }, opts.key);
					emit();
				},
				cancel() {
					if (!open) return;
					open = false;
					// Not replayed after a save either.
					during = during.filter((call) => !recorded.includes(call));
					const back = applyCalls(doc, undo, context);
					doc = back.failed ? start : back.doc;
					selection = before;
					keepSelection();
					emit();
				}
			};
		},
		select(next) {
			selection = next ? { ...next, nodes: [...next.nodes] } : null;
			keepSelection();
			emit();
		},
		undo() {
			if (saving) return;
			const entry = undoStack.at(-1);
			if (!entry) return;
			const result = applyCalls(doc, entry.undo, context);
			undoStack = undoStack.slice(0, -1);
			if (result.failed) {
				emit();
				return;
			}
			doc = result.doc;
			keeper.record(entry.undo, doc, entry.redo);
			redoStack = [...redoStack, entry];
			selection = entry.selection;
			last = null;
			keepSelection();
			emit();
		},
		redo() {
			if (saving) return;
			const entry = redoStack.at(-1);
			if (!entry) return;
			const result = applyCalls(doc, entry.redo, context);
			redoStack = redoStack.slice(0, -1);
			if (result.failed) {
				emit();
				return;
			}
			doc = result.doc;
			keeper.record(entry.redo, doc, entry.undo);
			undoStack = [...undoStack, entry];
			last = null;
			keepSelection();
			emit();
		},
		async save() {
			return editor.saveWith({});
		},
		async saveWith(saveOptions) {
			if (saving) {
				return {
					written: [],
					deleted: [],
					simplified: [],
					error: { kind: 'write', message: 'A save is running.' }
				};
			}
			saving = true;
			during = [];
			// Typing after this snapshot must not coalesce across the save boundary.
			last = null;
			const started = doc;
			const acknowledge = keeper.checkpoint();
			emit();
			let outcome: Awaited<ReturnType<typeof saveDocument>>;
			try {
				outcome = await saveDocument(host, started, { ...options.save, ...saveOptions });
			} finally {
				saving = false;
			}
			const edits = during;
			during = [];
			const { result, saved } = outcome;
			if (saved && (result.written.length || result.deleted.length || !result.error)) {
				// Stored now: the saved records (tasks done, images uploaded), with the edits made
				// meanwhile replayed onto them. Commands are id-addressed, so they apply to the saved
				// nodes; only if one does not apply, fall back to merging the documents.
				const replayed = edits.length ? applyCalls(saved, edits, context) : { doc: saved };
				doc =
					'failed' in replayed && replayed.failed
						? rebase(saved, started, doc)
						: doc === started
							? saved
							: replayed.doc;
				base = saved;
				if (doc !== saved) result.pending = true;
				if (!result.error) await acknowledge(saved, doc);
			}
			if (result.error?.kind === 'blocked') writable = false;
			lastSave = result;
			keepSelection();
			emit();
			return result;
		},
		async refreshWritable() {
			writable = (await writeBlock(host, doc)) === null;
			emit();
			return writable;
		},
		reset(next) {
			doc = next;
			base = next;
			markStored(next);
			selection = null;
			undoStack = [];
			redoStack = [];
			last = null;
			lastSave = undefined;
			emit();
		},
		drafts: keeper,
		overwrite: () => overwriteWith(editor),
		reload: (load) => reloadWith(editor, keeper, load),
		reapply: (draft) => reapplyDraft(editor, keeper, draft),
		restoreDrafts: async () => applyDrafts(editor, await keeper.list()),
		freeId(page) {
			return freeNodeId(pageOf(doc, page)?.value ?? {}, 'node');
		}
	};
	void editor.refreshWritable();
	return editor;
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/**
 * Whether two documents hold the same records, tasks and deletions. Cheap for the editor's
 * snapshots: untouched pages are the same objects, so only changed ones are compared as JSON.
 */
export function sameDocument(a: PageDocument, b: PageDocument): boolean {
	if (a === b) return true;
	if (a.did !== b.did || a.pages.length !== b.pages.length) return false;
	if (a.site.cid !== b.site.cid || !same(a.site.value, b.site.value)) return false;
	for (let i = 0; i < a.pages.length; i++) {
		const [x, y] = [a.pages[i], b.pages[i]];
		if (x === y) continue;
		if (x.rkey !== y.rkey || x.cid !== y.cid || !same(x.value, y.value)) return false;
	}
	return same(a.tasks, b.tasks) && same(a.deleted, b.deleted);
}

/**
 * The saved document with what changed in `current` since `started` (the snapshot the save took)
 * carried over: pages and the site that were edited meanwhile keep their new values on the saved
 * CIDs; tasks and deletions likewise. Returns `saved` itself when nothing changed meanwhile.
 */
export function rebase(
	saved: PageDocument,
	started: PageDocument,
	current: PageDocument
): PageDocument {
	if (current === started) return saved;
	const savedPages = new Map(saved.pages.map((page) => [page.rkey, page]));
	const startedPages = new Map(started.pages.map((page) => [page.rkey, page]));
	const pages = current.pages.map((page) => {
		const was = startedPages.get(page.rkey);
		const now = savedPages.get(page.rkey);
		if (!now) return page;
		// Unchanged since the save started: the saved record (its CID, its done tasks' fields).
		if (was && was.value === page.value) return now;
		return { ...page, cid: now.cid };
	});
	const site =
		current.site.value === started.site.value
			? saved.site
			: { ...current.site, cid: saved.site.cid };
	// Tasks the save finished stay finished: the current ones minus those it did.
	const done = started.tasks.filter((task) => !saved.tasks.includes(task));
	const tasks =
		current.tasks === started.tasks
			? saved.tasks
			: current.tasks.filter(
					(task) => !done.some((entry) => JSON.stringify(entry) === JSON.stringify(task))
				);
	const deleted = current.deleted.filter(
		(entry) => !started.deleted.includes(entry) || saved.deleted.some((d) => d.rkey === entry.rkey)
	);
	return { ...current, site, pages, tasks, deleted };
}
