/**
 * Page, navigation and section edits (E4d), from Blento's editor: they run on a draft and become
 * commands (`editCalls`), so they undo and replay like every other edit.
 *
 * ```ts
 * const { calls, result } = editCalls(doc, (draft) => addPage(draft, { title: 'About', path: '/about' }, tid()));
 * editor.runAll(calls);
 * ```
 */
export {
	diffCalls,
	editCalls,
	isBlank,
	toDraft,
	type AnyNode,
	type DraftDoc,
	type DraftPage
} from './draft.js';
export {
	addExternal,
	addPage,
	canNavigate,
	checkPath as checkDraftPath,
	companionsOf,
	deletePage,
	externalLink,
	FIRST_KINDS,
	inNavigation,
	isHome as isDraftHome,
	itemNode,
	itemPageOf,
	itemPathFor,
	linksTo,
	listsOpeningOn,
	moveNavigation,
	NAV_MAX,
	setNavigation as setDraftNavigation,
	openPostsElsewhere,
	openPostsHere,
	PAGE_KINDS,
	pageUri as draftPageUri,
	postLists,
	readItemLook,
	removeNavigation,
	renameNavigation,
	setHome as setDraftHome,
	setTitle,
	startSite,
	toggleNavigation,
	uniquePath,
	writeItemLook,
	type FirstKind,
	type ItemLook,
	type NewPage,
	type PageKind as NewPageKind,
	type PathCheck
} from './pages.js';
export {
	addSection as addDraftSection,
	isLinksFlow,
	move,
	moveSection as moveDraftSection,
	NEW_SECTIONS,
	newSection,
	pageKind,
	prepare,
	removeSection as removeDraftSection,
	sectionKind,
	setWidth,
	widthOf,
	type NewSection,
	type PageKind,
	type SectionKind,
	type Width
} from './stack.js';
export {
	addLink,
	changeLook,
	editableUri,
	ensureIconRow,
	findLink,
	iconRowOf,
	isIconRow,
	isLink,
	linkFields,
	linkUri,
	LOOKS,
	lookFor,
	lookOf,
	moveLink,
	newLink,
	newLinksColumn,
	removeLink,
	setFields,
	setLook,
	titleFor,
	type LinkContext,
	type LinkFields,
	type Look as LinkLook
} from './links.js';
export * from './lists.js';
export { isMarkdown, readText, writeText } from './text.js';
export {
	PRESETS,
	readLook,
	SCHEME_OPTIONS,
	setColor,
	setPreset,
	setScheme,
	type Look as SiteLook
} from './look.js';
export {
	bentoGrids,
	ensureGrid,
	isBentoGrid,
	isPlaced,
	profileNode,
	readSettings,
	writeSettings,
	type SiteSettings
} from './tree.js';
export { blankDocument, capabilities, type Capabilities } from './site.js';
