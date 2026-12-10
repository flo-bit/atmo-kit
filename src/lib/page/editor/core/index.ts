/**
 * `@atmo-dev/kit/page-editor/core`: the headless page editor. E2: the save pipeline (tasks,
 * checks, writes with `swapRecord`, the host's gates), `FakeRepo`, and the pure helpers for host
 * endpoints. E4 adds the document, commands, history, selection and clipboard.
 */
export type * from './types.js';
export type { PageDocument, PageTask, StoredPage, StoredRecord } from '../../types/records.js';
export type { SaveError, SaveResult, SimplifiedTask } from '../../types/save.js';
export type {
	AnyPureCardType,
	NodePatch,
	PureCardType,
	SettingsField,
	SettingsFieldKind,
	SettingsProps,
	WriteContext
} from '../../types/card.js';

export {
	hasLegacyRecords,
	hostIO,
	isPageSaveError,
	LEGACY_PROBE,
	PageSaveError,
	saveDocument,
	writeBlock,
	type SaveDocumentOptions,
	type SaveDocumentOutcome
} from './document-save.js';
export {
	CHANGED_ELSEWHERE,
	hasUnsent,
	isMigrated,
	isChanged,
	markStored,
	saveSite,
	type RepoIO,
	type SaveIO,
	type SaveSiteOptions,
	type SiteSaveResult
} from './save.js';
export {
	copyRefusalFor,
	decodeDataImage,
	findNode,
	readBlobUrl,
	runTasks,
	sectionsOf,
	TASK_ORDER,
	WriteError,
	type Skipped,
	type WriteIO
} from './tasks.js';
export {
	blobCid,
	COPY_LIMIT,
	imageTypeOf,
	prepareCopy,
	type Bytes,
	type CopyRefusal
} from './blob.js';
export {
	checkPath,
	cleanPath,
	isHome,
	isItemPage,
	isItemPath,
	markPaths,
	navigationOf,
	navigationProblems,
	navPage,
	pageProblems,
	pageUri,
	pathOf,
	RESERVED_SEGMENTS,
	siteUri,
	slugify,
	titleOf,
	type NavEntry,
	type PathCheck
} from './paths.js';
export { parseSafeUrl, readLimited, readLimitedBytes } from './net.js';
export { FakeRepo } from './fake-repo.js';
export * from '../../cards/pure/index.js';
export {
	applyCalls,
	applyCommand,
	blankSection,
	COMMAND_NAMES,
	type CommandContext
} from './commands.js';
export { childrenOf, everyId, locate, pageOf, taskKey, tasksOf, type NodeLocation } from './doc.js';
export {
	createPageEditor,
	rebase,
	sameDocument,
	type CorePageEditor,
	type PageEditorOptions
} from './editor.js';
export {
	CLIPBOARD_MIME,
	copySelection,
	pasteFile,
	pasteNodes,
	pasteUrl,
	readClipboard,
	removeSelection,
	selectAll,
	selectedNodes,
	selectNode,
	typeForUrl,
	type ClipboardData,
	type PasteOptions,
	type PasteTarget
} from './clipboard.js';
export {
	cellOf,
	cellsOf,
	compactItems,
	editedOnOf,
	findValidPosition,
	fixAllCollisions,
	fixCollisions,
	fixGridFor,
	GRID_COLUMNS,
	hasOverlaps,
	isEditableGrid,
	itemOf,
	leadOf,
	mirrorItemSize,
	mirrorLayout,
	overlaps,
	sanitizeBounds,
	setItemCell,
	setPositionOfNewItem,
	shouldMirror,
	withCells,
	type GridItem,
	type LayoutMode
} from './grid.js';
export * from './edit/index.js';
export {
	applyDrafts,
	createDraftKeeper,
	currentCids,
	draftKey,
	memoryDraftStore,
	openWithDrafts,
	overwrite,
	reapplyDraft,
	recordsOf,
	reload,
	replay,
	type DraftKeeper,
	type DraftState,
	type ReapplyResult,
	type RecordDraft
} from './drafts.js';
