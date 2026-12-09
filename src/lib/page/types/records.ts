/**
 * The `page.atmo` records as the host, card types and the editor core see them.
 *
 * Decision (E1): these are structural stand-ins. T2-kit brings the generated lexicon types and
 * points `PageNode`, `SiteRecord` and `PageRecordValue` at them (`Node`, `Site`, `Page`). The
 * stand-ins name only fields the lexicons have, all as loosely typed as the generated ones or
 * looser, so code written against them keeps compiling when they narrow.
 */

/** Any `$type`d object: a content, presentation, layout, placement or source declaration. */
export interface Typed {
	$type?: string;
}

/** A blob reference as `com.atproto.repo.uploadBlob` returns it. */
export interface BlobRef {
	$type: 'blob';
	ref: { $link: string };
	mimeType: string;
	size: number;
}

/** `page.atmo.defs#image`. */
export interface PageImage {
	$type?: 'page.atmo.defs#image';
	image: BlobRef;
	alt?: string;
	aspectRatio?: { width: number; height: number };
}

/** `page.atmo.theme#color`. Built with `toColor` (T2), never from a stored string. */
export interface PageColor extends Typed {
	$type?: string;
}

/** `page.atmo.defs#fallback`: what other renderers show for a node they do not know. */
export interface NodeFallback {
	$type?: 'page.atmo.defs#fallback';
	title: string;
	description?: string;
	uri?: string;
	image?: PageImage;
}

/** `page.atmo.defs#nodeStyle`. Unknown values are kept and rendered as the default. */
export interface NodeStyle {
	$type?: 'page.atmo.defs#nodeStyle';
	align?: 'start' | 'center' | 'end' | (string & {});
	verticalAlign?: 'top' | 'center' | 'bottom' | (string & {});
	textSize?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl' | (string & {});
	surface?: 'default' | 'base' | 'accent' | 'transparent' | (string & {});
	color?: PageColor;
	/** Degrees, -180 to 180. */
	rotation?: number;
	width?: 'narrow' | 'normal' | 'full' | (string & {});
}

/** `page.atmo.placement#cell`: grid units. */
export interface GridCell {
	$type?: 'page.atmo.placement#cell';
	x?: number;
	y?: number;
	width?: number;
	height?: number;
}

/**
 * The two arrangements of a grid (`page.atmo.placement#gridCell`). `default` is the narrow one
 * every renderer can use; `wide` is optional.
 */
export type Arrangement = 'default' | 'wide';

/** `page.atmo.defs#node`. Unknown `$type`s anywhere in it are kept as they are. */
export interface PageNode {
	$type?: 'page.atmo.defs#node';
	/** Unique within its page, 1–64 characters. */
	id: string;
	kind: 'container' | 'leaf' | (string & {});
	label?: string;
	/** Editor hint for a top-level node: the section kind it was created as. */
	preset?: 'grid' | 'links' | 'list' | 'profile' | 'text' | (string & {});
	content?: Typed;
	presentation?: Typed;
	fallback?: NodeFallback;
	inputs?: Typed[];
	generatedChildren?: Typed;
	children?: PageNode[];
	layout?: Typed;
	placement?: Typed & { default?: GridCell; wide?: GridCell };
	style?: NodeStyle;
}

/** `page.atmo.defs#navItem`. */
export interface NavItem {
	$type?: 'page.atmo.defs#navItem';
	label: string;
	uri: string;
}

/** `page.atmo.site` (always rkey `self`). */
export interface SiteRecord {
	$type: 'page.atmo.site';
	/** AT URI of the home `page.atmo.page`. */
	home: string;
	name?: string;
	description?: string;
	canonicalUrl?: string;
	icon?: PageImage;
	openGraphImage?: PageImage;
	navigation?: NavItem[];
	publication?: string;
	theme?: Typed;
	updatedAt?: string;
}

/** `page.atmo.page` (rkey: a TID). */
export interface PageRecordValue {
	$type: 'page.atmo.page';
	/** AT URI of the site record. */
	site: string;
	title?: string;
	description?: string;
	path?: string;
	/** Starting option, written once on create. T2 adds `list` (spec §5.3). */
	preset?: 'bento' | 'links' | 'sections' | 'list' | (string & {});
	sections?: PageNode[];
	icon?: PageImage;
	openGraphImage?: PageImage;
	theme?: Typed;
	updatedAt?: string;
}

/** A record of one repository as `getRecord`/`listRecords` return it. */
export interface RepoRecord<T = unknown> {
	uri: string;
	cid: string;
	value: T;
}

/** A record the editor holds: its value and the CID it had when last read or written. */
export interface StoredRecord<T> {
	/** Null: not in the repository yet. */
	cid: string | null;
	value: T;
}

export interface StoredPage extends StoredRecord<PageRecordValue> {
	rkey: string;
}

/**
 * What the save still has to do before records are written (today's `Todo` from
 * `@blento/atmo-page`, moved here unchanged in shape). `page` is the page's record key (or the
 * legacy page key for a migrated site); `field` is a dotted path from the node.
 *
 * Decision (E1): tasks live in `page`, not `page-editor/core`, because card types' `write`
 * returns them and card types are shared by the renderer.
 */
export type PageTask =
	/** Fetch (`http(s)`, only through `images.fetchExternal`) or decode (`data:image/*`) an image, upload it, store it at `field`. */
	| { kind: 'uploadImage'; page: string; node: string; field: string; url: string; alt?: string }
	/** Re-upload an own blob stored under a non-image type (an SVG as `application/xml`). */
	| {
			kind: 'reuploadBlob';
			page: string;
			node: string;
			field: string;
			cid: string;
			mimeType: string;
			alt?: string;
			aspectRatio?: { width: number; height: number };
	  }
	/** The site icon, re-uploaded as `reuploadBlob` does; stored as `site.icon`. */
	| { kind: 'reuploadIcon'; page: ''; node: ''; cid: string; mimeType: string }
	/** Replace the handle in this AT URI with the account's DID. */
	| { kind: 'resolveHandle'; page: string; node: string; field: string; uri: string }
	/** Upload this SVG (a drawing) with `Content-Type: image/svg+xml`; the node holds its CID already. */
	| { kind: 'uploadDrawing'; page: string; node: string; field: string; cid: string; svg: string }
	/** Copy a video blob of the owner's own repository onto this node. `did` is always the owner. */
	| { kind: 'copyVideo'; page: string; node: string; did: string; cid: string; mimeType: string };

/**
 * The editor's document: the records, the pending tasks, nothing derived (spec §4.1). Returned
 * by `host.legacy.migrate` too, so it lives in `page` and `page-editor/core` re-exports it.
 *
 * Decisions (E1):
 * - "Migrated" is not stored: a site is migrated when `site.cid` is not null.
 * - `origin` records where the records came from, because the save's legacy gate (§2.7) needs
 *   it and it cannot be derived from the records alone.
 * - Deleted pages are kept in `deleted` until the save removes them, last.
 */
export interface PageDocument {
	did: string;
	/**
	 * `stored`: read from `page.atmo.*` records. `legacy`: built by `host.legacy.migrate` from
	 * `app.blento.*` records. `blank`: the account has neither; the editor starts a new site.
	 */
	origin: 'stored' | 'legacy' | 'blank';
	site: StoredRecord<SiteRecord>;
	/** In the order the editor shows them; the home page need not be first. */
	pages: StoredPage[];
	tasks: PageTask[];
	/** Pages removed in this session, deleted by the save after the site record is written. */
	deleted: { rkey: string; cid: string | null }[];
}
