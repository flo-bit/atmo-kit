/**
 * The `page.atmo` records as the host, card types and the editor core see them: the types
 * generated from the lexicons (`../generated/`), under shorter names.
 *
 * E1 declared structural stand-ins here; T2-kit points them at the generated types. Known
 * `$type`s in a union are checked strictly; records may hold others, which renderers show through
 * their `fallback` and editors keep as they are.
 */
import type { Blob } from '@atcute/lexicons';
import type {
	PageAtmoDefs,
	PageAtmoPage,
	PageAtmoPlacement,
	PageAtmoSite,
	PageAtmoTheme
} from '../generated/index.js';

/** Any `$type`d object: a content, presentation, layout, placement or source declaration. */
export interface Typed {
	$type?: string;
}

/** A blob reference as `com.atproto.repo.uploadBlob` returns it. */
export type BlobRef = Blob;

/** `page.atmo.defs#image`. */
export type PageImage = PageAtmoDefs.Image;

/** `page.atmo.theme#color`. Built with `toColor`, never from a stored string. */
export type PageColor = PageAtmoTheme.Color;

/** `page.atmo.theme#inline`: a site theme, or a page's override of it. */
export type Theme = PageAtmoTheme.Inline;

/** `page.atmo.defs#fallback`: what other renderers show for a node they do not know. */
export type NodeFallback = PageAtmoDefs.Fallback;

/** `page.atmo.defs#nodeStyle`. Unknown values are kept and rendered as the default. */
export type NodeStyle = PageAtmoDefs.NodeStyle;

/** `page.atmo.placement#cell`: grid units. */
export type GridCell = PageAtmoPlacement.Cell;

/**
 * The two arrangements of a grid (`page.atmo.placement#gridCell`). `default` is the narrow one
 * every renderer can use; `wide` is optional.
 */
export type Arrangement = 'default' | 'wide';

/** `page.atmo.defs#node`. */
export type PageNode = PageAtmoDefs.Node;

/** `page.atmo.defs#navItem`. */
export type NavItem = PageAtmoDefs.NavItem;

/** `page.atmo.site` (always rkey `self`). */
export type SiteRecord = PageAtmoSite.Main;

/** `page.atmo.page` (rkey: a TID). */
export type PageRecordValue = PageAtmoPage.Main;

/** The names `@blento/atmo-page` used for the same types. */
export type { PageNode as Node, SiteRecord as Site, PageRecordValue as Page };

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
	/**
	 * The name `tasks` use for this page when it is not `rkey`: a page `host.legacy.migrate` made
	 * from a legacy page (Blento: `blento.self`). Absent: tasks name the page by `rkey`.
	 */
	key?: string;
}

/**
 * What the save still has to do before records are written (today's `Todo` from
 * `@blento/atmo-page`, moved here unchanged in shape). `page` is the page's record key (or its
 * `StoredPage.key`, for a page migrated from a legacy page); `field` is a dotted path from the
 * node.
 *
 * Image URLs in `uploadImage`: `data:image/*` and `blob:` URLs (a file the editor read in this
 * browser) are read by the core itself and never sent to a hook; `http(s)` URLs go only through
 * `images.fetchExternal`, and stay links without it.
 *
 * Decision (E1): tasks live in `page`, not `page-editor/core`, because card types' `write`
 * returns them and card types are shared by the renderer.
 */
export type PageTask =
	/** Fetch (`http(s)`, only through `images.fetchExternal`) or read (`data:image/*`, `blob:`) an image, upload it, store it at `field`. */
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
