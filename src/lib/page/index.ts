/**
 * `@atmo-dev/kit/page`: the page.atmo format. The lexicons and their generated types, validation,
 * record checks, node builders, routing and colour references, plus the shared types the renderer
 * and editor build on. Pure: runs in the browser, in Workers and in Node.
 */
export * as lexicons from './generated/index.js';
export {
	PAGE_BUDGET,
	countNodes,
	isValidPath,
	recordBytes,
	validateRecord,
	withinBudget,
	type Issue
} from './format/validate.js';
export {
	isSafeSvg,
	isSafeUri,
	isValidRecordKey,
	pageIssues,
	recordIssues,
	siteIssues,
	type RecordCheckOptions
} from './format/check.js';
export {
	HEADING_SIZES,
	ICON_PLATFORMS,
	OWNER,
	TEXT_SIZES,
	TOOLS_ATMO,
	appLinkUri,
	aspectRatio,
	authorFeed,
	datetime,
	fallback,
	freeId,
	imageSource,
	isBlob,
	isImageBlob,
	itemsBinding,
	latestRecord,
	listNode,
	query,
	recordsBinding,
	repoRecords,
	toUri,
	truncate,
	viewNode,
	webUrl,
	type NodeParts
} from './format/builders.js';
export {
	hasParam,
	itemHref,
	listOf,
	normalizePath,
	pageHref,
	route,
	sitePath,
	sitePaths,
	usablePages,
	type PageEntry
} from './format/route.js';
export { palette, toColor, type Rgb, type ThemeColor } from './format/color.js';

/** Collection NSIDs. */
export const SITE = 'page.atmo.site';
export const PAGE = 'page.atmo.page';

export type * from './types/records.js';
export type * from './types/sources.js';
export type * from './types/card.js';
export type * from './types/host.js';
export type * from './types/save.js';
export type * from './types/load.js';
