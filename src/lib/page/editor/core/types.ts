/**
 * The headless editor's API (spec §4.1–4.3): commands, selection, history and the editor object.
 * Plain TypeScript, no runes; `page-editor` wraps the snapshot in `$state.raw`.
 */
import type {
	Arrangement,
	GridCell,
	NavItem,
	NodeStyle,
	PageDocument,
	PageNode,
	PageRecordValue,
	PageTask,
	SiteRecord,
	Typed
} from '../../types/records.js';
import type { PageHost } from '../../types/host.js';
import type { SaveResult } from '../../types/save.js';

/** A patch where `null` removes a field and an absent key leaves it. */
export type Patch<T> = { [K in keyof T]?: T[K] | null };

/** The style keys that are a node's look (`setStyle`), not its card type's. */
export type LookKey = 'surface' | 'color' | 'rotation' | 'width';

/** The kinds of top-level section the editor can add (`node.preset`). */
export type SectionPreset = 'grid' | 'links' | 'list' | 'text' | 'profile';

/**
 * Every command and its arguments. `page` is always a page record key, `node` a node id.
 *
 * Decisions (E1):
 * - **Ids come in, not out.** Commands are pure and replayable (drafts reapply them after a
 *   conflict), so new node ids and page record keys are arguments. The editor object fills them
 *   in (`freeId`, a TID) before it runs a command; the inverse carries the same ids.
 * - **`replaceNode`** exists for inverses (`editCard`, `setStyle`) and for paste. `editCard`'s
 *   inverse is the old node, not the old settings: a difference write is not invertible through
 *   settings.
 * - **`removeNode` removes sections too**; there is no `removeSection`.
 * - **Tasks travel with nodes.** `insertNode` and `replaceNode` take the tasks of the node they
 *   put back, so undo restores pending uploads with their nodes (§4.2).
 */
export interface Commands {
	/** Put a node into a section or container. `parent` absent: a new top-level section. */
	insertNode: {
		page: string;
		node: PageNode;
		parent?: string;
		/** Position among the parent's children. Default: last. */
		index?: number;
		tasks?: PageTask[];
	};
	/** Remove a node, its children and their tasks. */
	removeNode: { page: string; node: string };
	/** Move a node to another parent, position or page. In a grid, use `setCell` for its cell. */
	moveNode: { page: string; node: string; toPage?: string; parent?: string; index: number };
	/**
	 * Place a node in one arrangement of its grid. The core fixes collisions; the inverse is one
	 * `setCells` with the old cells of every node it moved.
	 */
	setCell: { page: string; node: string; arrangement: Arrangement; cell: GridCell };
	/**
	 * Set cells exactly as given, without fixing collisions. For inverses of `setCell` and of
	 * layout changes (`mirrorLayout`), so undo restores the grid exactly. `cell: null` removes
	 * the node's cell in that arrangement (a `wide` cell it did not have).
	 *
	 * Decision (E1 follow-up): a raw command rather than `replaceNode` per node, so an undo touches
	 * only placements and keeps edits made to the nodes' content in between.
	 */
	setCells: {
		page: string;
		arrangement: Arrangement;
		cells: { node: string; cell: GridCell | null }[];
	};
	/** New settings for a node's card type: the core runs `write` and applies the difference. */
	editCard: { page: string; node: string; settings: unknown };
	/**
	 * The node's look: surface, colour, rotation, width, and its caption (`label`). The text style
	 * (`align`, `verticalAlign`, `textSize`) is the card type's (`editCard`).
	 *
	 * Decision (E4a, from the E1 review): `Pick`ed to the look keys, so a look edit cannot change
	 * what a card's `write` owns.
	 */
	setStyle: {
		page: string;
		node: string;
		style: Patch<Pick<NodeStyle, LookKey>>;
		label?: string | null;
	};
	/** Swap a node for another with the same id, with its tasks. */
	replaceNode: { page: string; node: PageNode; tasks?: PageTask[] };
	/** A new top-level section. `section` absent: a blank one of `preset`, with id `id`. */
	addSection: {
		page: string;
		preset: SectionPreset;
		id: string;
		section?: PageNode;
		index?: number;
	};
	moveSection: { page: string; section: string; index: number };
	/** A new page. `rkey` is a fresh TID. */
	addPage: { rkey: string; page: PageRecordValue; index?: number };
	/**
	 * Remove a page: it leaves `doc.pages`, its tasks are dropped, and it goes into `doc.deleted`
	 * when it is stored. The inverse is `restorePage`.
	 */
	removePage: { rkey: string };
	/**
	 * Put a removed page back as it was: its stored `cid`, its position and its tasks, and take it
	 * out of `doc.deleted`, so the save neither deletes it nor writes it as new.
	 *
	 * Decision (E1 follow-up): its own command, not an `addPage` with a `cid`, because `addPage`
	 * stays the command for new pages and never claims a stored CID.
	 */
	restorePage: {
		rkey: string;
		page: PageRecordValue;
		cid: string | null;
		index: number;
		tasks?: PageTask[];
		/** The page's `StoredPage.key`, when it had one. */
		key?: string;
	};
	/**
	 * Fields of a page record other than `sections` (`theme` has `setTheme`).
	 *
	 * Decision (E4d): `preset` added, for `startSite` and new pages' kinds.
	 */
	setPage: {
		rkey: string;
		patch: Patch<
			Pick<PageRecordValue, 'title' | 'description' | 'path' | 'icon' | 'openGraphImage' | 'preset'>
		>;
	};
	setHome: { rkey: string };
	setNavigation: { navigation: NavItem[] };
	/** `page` absent: the site theme; present: that page's override. `null` removes an override. */
	setTheme: { page?: string; theme: Typed | null };
	setSite: {
		patch: Patch<
			Pick<
				SiteRecord,
				'name' | 'description' | 'canonicalUrl' | 'icon' | 'openGraphImage' | 'publication'
			>
		>;
	};
}

export type CommandName = keyof Commands;

/** A command as data: what history, drafts and inverses store. */
export type CommandCall = {
	[K in CommandName]: { name: K; args: Commands[K] };
}[CommandName];

/** What a command does when it applies. */
export interface CommandResult {
	doc: PageDocument;
	/** Applied in order to the new `doc`, they give back the old one (tasks included). */
	inverse: CommandCall[];
	/** Tasks this command added; they are in `doc.tasks` already. */
	tasks: PageTask[];
}

/**
 * Why a command did not apply; the document is unchanged.
 * - `missing`: the page or node is gone (a reapplied draft drops and lists these).
 * - `invalid`: the arguments are not allowed (a duplicate id, a card type's `write` error).
 * - `forbidden`: the node's edit level does not allow it (`editCard` on a `cell`-level node).
 */
export interface CommandError {
	error: { code: 'missing' | 'invalid' | 'forbidden'; message: string };
}

export type CommandOutcome = CommandResult | CommandError;

/** A command: a pure function of the document and its arguments. */
export type Command<K extends CommandName> = (
	doc: PageDocument,
	args: Commands[K]
) => CommandOutcome;

/**
 * Node ids plus an optional focus. In the core so commands keep it valid (a removed node leaves
 * it); never saved, never in history.
 *
 * Decision (E1): a selection is on one page. `focus` is the node being edited in place and, when
 * the editor UI knows it, the settings field (`SettingsField.key`) that has the cursor.
 */
export interface Selection {
	page: string;
	nodes: string[];
	focus?: { node: string; field?: string };
}

/** One undo step: one command or one transaction. */
export interface HistoryEntry {
	/** Applied in order, they undo the step. */
	undo: CommandCall[];
	/** Applied in order, they redo it. */
	redo: CommandCall[];
	/** Selection to restore on undo. */
	selection: Selection | null;
}

/** Steps grouped into one undo entry: a drag, or a run of typing. */
export interface Transaction {
	run<K extends CommandName>(name: K, args: Commands[K]): CommandOutcome;
	/** One history entry for everything run. Nothing run: no entry. */
	commit(): void;
	/** Undo everything run in it; no history entry. */
	cancel(): void;
}

/** What the editor shows. A new object on every change. */
export interface EditorSnapshot {
	doc: PageDocument;
	selection: Selection | null;
	canUndo: boolean;
	canRedo: boolean;
	/** True while a save writes; undo, redo and saving again are off meanwhile (#392 B1). */
	saving: boolean;
	/** The document differs from what the repository has. */
	dirty: boolean;
	/** False when `canWrite` said no, nobody is signed in, the viewer is not the owner or the host cannot write. */
	writable: boolean;
	lastSave?: SaveResult;
}

/** What `createPageEditor(host, doc)` returns (E4a). */
export interface PageEditor {
	readonly host: PageHost;
	get(): EditorSnapshot;
	/** Called with each new snapshot. Returns the unsubscribe function. */
	subscribe(listener: (snapshot: EditorSnapshot) => void): () => void;
	/** Run one command as its own history entry. */
	run<K extends CommandName>(name: K, args: Commands[K]): CommandOutcome;
	/**
	 * Group commands into one history entry. Decision (E1): typing coalesces by `key` — a new
	 * transaction with the key of the last committed one, within a short time, joins its entry.
	 */
	transaction(opts?: { key?: string }): Transaction;
	select(selection: Selection | null): void;
	undo(): void;
	redo(): void;
	save(): Promise<SaveResult>;
	/** A new node id, free on `page`. */
	freeId(page: string): string;
}

/** The MIME type of nodes on the clipboard (§4.2). */
export type PageClipboardMime = 'application/x-page-atmo+json';

/**
 * What `application/x-page-atmo+json` holds. Pasted nodes get new ids; blobs of another
 * repository become `uploadImage` tasks (or links without `fetchExternal`).
 */
export interface ClipboardPayload {
	$type: 'page.atmo.clipboard';
	/** The repository the nodes were copied from. */
	did: string;
	nodes: PageNode[];
	tasks?: PageTask[];
}
