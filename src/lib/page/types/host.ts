/**
 * The host interface (spec §2): one object an app passes to `loadPage`, `PageView` and
 * `createPageEditor`. Everything optional has a stated fallback, and a host with no optional
 * member set must still render and save (the second-host fixture SPA checks it).
 */
import type { CardRegistry, ServiceName } from './card.js';
import type { BlobRef, PageDocument, RepoRecord } from './records.js';
import type { SaveResult } from './save.js';
import type { DepRecorder, ResolveContext } from './sources.js';

/**
 * Repository access. The host passes functions, not an agent (as `EditorAdapter` in events).
 *
 * Writes name their `repo` explicitly. Before any write the core checks
 * `doc.did === viewer.did === repo`; hosts pass `repo` through to the PDS and never substitute
 * the session DID. A refusal the person should see is thrown as a `PageSaveError`
 * (`page-editor/core`): an `Error` whose `name` is `'PageSaveError'`, its `message` shown as is.
 * A failed swap is an error with `status: 409` or an `InvalidSwap` error name.
 */
export interface PageRepo {
	/** Null only for `RecordNotFound`; every other failure throws. */
	getRecord(did: string, collection: string, rkey: string): Promise<RepoRecord | null>;
	/**
	 * Every record of the collection, oldest record key first, or the first `limit`. Throws
	 * rather than return a partial list.
	 *
	 * Decision (E1): no cursor in the interface; paging is the host's. `limit` exists for the
	 * legacy probe (`app.blento.page`, limit 1, spec §2.7).
	 */
	listRecords(did: string, collection: string, opts?: { limit?: number }): Promise<RepoRecord[]>;
	/**
	 * Editing only. `swapRecord` is required: the CID the record must have, or null for "must not
	 * exist". A failed swap throws (the core reports a conflict). A host that cannot swap cannot
	 * edit: leave the writes out.
	 */
	putRecord?(opts: {
		repo: string;
		collection: string;
		rkey: string;
		record: Record<string, unknown>;
		swapRecord: string | null;
	}): Promise<{ uri: string; cid: string }>;
	/**
	 * A record that is already gone is not an error. The core always passes `swapRecord` (the CID
	 * it read), so a page changed elsewhere meanwhile is not deleted; a failed swap throws.
	 * Absent: a save with a stored page to delete is refused before anything is written.
	 */
	deleteRecord?(opts: {
		repo: string;
		collection: string;
		rkey: string;
		swapRecord?: string;
	}): Promise<void>;
	/**
	 * A PDS's `uploadBlob` takes no repository: the blob goes to the session's. The host refuses
	 * (throws) when `repo` is not the session's DID, rather than upload into another account.
	 * Absent: images stay links and drawings cannot be saved.
	 */
	uploadBlob?(opts: { repo: string; bytes: Blob; mimeType: string }): Promise<BlobRef>;
}

/**
 * Image hooks (spec §2.2). Every implementation must follow these rules; Blento's is tested
 * against them:
 *
 * - **Authenticated.** `fetchExternal` and `copyOwnBlob` endpoints serve only signed-in accounts.
 * - **SSRF.** The URL goes through `parseSafeUrl` (https/http only, no credentials, no private
 *   or local addresses). No redirects are followed (`redirect: 'manual'`; a redirect is a
 *   failure).
 * - **Raster images only**, the type taken from the bytes, not the header; size capped through
 *   `readLimited` (images 10 MB, videos 40 MB).
 * - **`copyOwnBlob` uses the session's DID**, never one passed in.
 * - **`blobUrl` never serves `image/svg+xml` from the host's own origin**, unless the response
 *   has `Content-Security-Policy: sandbox` and `Content-Disposition: attachment`.
 * - `data:image/*` is decoded in the browser and never sent to a hook.
 * - Without an optional hook the task takes its "unusable source" path: the node keeps its link
 *   or fallback, the save goes on, `SaveResult.simplified` lists it.
 */
export interface ImageHooks {
	/**
	 * URL for a stored blob. The kit's default: the Bluesky CDN, the PDS `getBlob` for types the
	 * CDN refuses.
	 */
	blobUrl(did: string, blob: BlobRef, opts: { size: 'thumb' | 'full' }): string;
	/** Bytes of an external image for upload; null when refused or unreachable. Absent: pasted image URLs stay links. */
	fetchExternal?(url: string): Promise<Blob | null>;
	/**
	 * Re-type (`image`) or copy (`video`) a blob of the signed-in account's own PDS. A refusal
	 * returns its reason, which `SaveResult.simplified` reports; the node keeps its link. Throw
	 * only for failures the save must stop on (signed out, offline). Absent: skipped as `missing`.
	 *
	 * Decision (E1 follow-up): `{ refused }` as Blento's `WriteIO.copyOwnBlob` returns today, so
	 * `write.test.ts` ports unchanged. `null` stays accepted and means `rejected`.
	 */
	copyOwnBlob?(opts: {
		cid: string;
		as: 'image' | 'video';
	}): Promise<BlobRef | { refused: CopyRefusal } | null>;
	/**
	 * Shrink and measure a raster image before upload (Blento: a canvas resize). Return the input
	 * when it can't or shouldn't (SVG, GIF, unreadable). Never throws. Absent: uploaded as is,
	 * without an aspect ratio unless the task has one.
	 *
	 * Decision (E1 follow-up): browser work, so it is a host hook rather than kit code (the core
	 * runs in Node too).
	 */
	prepare?(image: Blob): Promise<{ bytes: Blob; aspectRatio?: { width: number; height: number } }>;
}

/**
 * Why a blob of the owner's repository could not be copied (`ImageHooks.copyOwnBlob`).
 * - `missing`: no such blob. `unsupported`: not a type that can be re-typed. `unsafe`: an SVG
 *   that fails `isSafeSvg`. `tooLarge`: over the cap. `rejected`: the PDS refused the upload.
 *   `failed`: the server could not do the copy (a video only; repeating would fail again).
 */
export type CopyRefusal = 'missing' | 'unsupported' | 'unsafe' | 'tooLarge' | 'rejected' | 'failed';

/**
 * Optional index reads (Blento: Contrail), tried before the PDS.
 *
 * Decision (E1): one method mirroring `listRecords`. `complete: false` makes `page-load` fall back
 * to the PDS; results from another DID are dropped by `page-load` either way (§3.5).
 */
export interface IndexReader {
	listRecords(
		did: string,
		collection: string,
		opts?: { limit?: number }
	): Promise<{ records: RepoRecord[]; complete: boolean }>;
}

/**
 * An app service a card type needs to be created (Giphy search, geocoding, …).
 *
 * Decision (E1): one untyped call per service; each card type that `needs` it documents its
 * methods and result shape. The host's implementation holds keys and talks to its own endpoints.
 */
export interface ServiceClient {
	call<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T>;
}

/** Link building (spec §2.5). The kit never sees hostnames. */
export interface LinkBuilder {
	/** URL prefix of a site in this app: Blento `/p/<handle>` or '' on a site host; atmo.social `/sites/<handle>`. */
	siteBase(site: { did: string; handle: string }): string;
	/** A profile outside the site (avatars, mentions). */
	profile(did: string, handle?: string): string;
	/**
	 * The canonical public URL of `path` on the site. Default: `site.canonicalUrl`, else
	 * `https://atmo.page/p/<handle>`. Undefined: no canonical link.
	 */
	canonical?(
		site: { did: string; handle: string; canonicalUrl?: string },
		path: string
	): string | undefined;
	/** Whether links inside the site are full reloads. Blento: true. Default false. */
	reloadSiteLinks?: boolean;
}

/**
 * A moderation verdict (spec §2.8), applied at view time in `PageView`.
 *
 * Decision (E1): shaped like `TileVerdict`. `hidden` wins over `warning`; for the site DID,
 * `hidden` shows `reason` instead of the page.
 */
export interface Verdict {
	/** Show nothing of it. */
	hidden?: boolean;
	/** Show it behind this warning. */
	warning?: string;
	/** Why, for people. */
	reason?: string;
}

/** What the host turns on. Every flag defaults as noted. */
export interface PageFeatures {
	/** Item pages of lists (`/<list>/<rkey>`). Default true. */
	itemPages?: boolean;
	/** More than one page and site navigation. Default true. */
	multipage?: boolean;
	/** The editor offers custom domain settings (through the host's `siteSettings` snippet). Default false. */
	customDomain?: boolean;
	/** Card types' `live` reads in the browser. Default true; false shows the stored state. */
	live?: boolean;
}

/** Where unsaved editor state survives a reload (spec §4.3), per device. Values are JSON. */
export interface DraftStore {
	get(key: string): Promise<unknown>;
	set(key: string, value: unknown): Promise<void>;
	delete(key: string): Promise<void>;
}

export interface PageHost {
	/** Reads, and writes when editing. Without a session reads are public reads from the owner's PDS. */
	repo: PageRepo;
	/** The signed-in account, or null. */
	viewer: { did: string; handle?: string } | null;
	/**
	 * Kill switch, checked when the editor opens and before each save. False or a rejection: Save
	 * is off and the editor says so. Absent: true.
	 */
	canWrite?(): boolean | Promise<boolean>;

	images: ImageHooks;
	/**
	 * A sources context for one render or one editor preview (§2.3). Fail closed: without
	 * `allowedOrigins`, `#endpoint` and `fetchJson` are refused.
	 */
	sources(opts: {
		did: string;
		routeParams?: Record<string, string>;
		deps?: DepRecorder;
	}): ResolveContext;
	/** Optional index reads. Absent: PDS only. */
	index?: IndexReader;

	/** Which card types this app shows and offers (§3.3). */
	cards: CardRegistry;
	/** App services some card types need to be *created*. Absent: those types are not offered. */
	services?: Partial<Record<ServiceName, ServiceClient>>;

	links: LinkBuilder;
	features?: PageFeatures;
	/**
	 * View-time moderation of the site DID and of others' posts and images shown in lists.
	 * Absent: everything is shown.
	 */
	moderate?(subject: { did: string } | { uri: string }): Verdict | Promise<Verdict>;
	/**
	 * Legacy sites (§2.7). Absent: legacy sites render the canonical atmo.page link, and the editor
	 * refuses to create a site over legacy records ("Edit on atmo.page").
	 */
	legacy?: { migrate(did: string): Promise<PageDocument> };
	/** Records the core must refuse to write (Blento: placeholder tiles). Absent: none. */
	forbiddenRecords?: (uri: string) => boolean;
	/** Absent: unsaved edits are lost on reload. */
	drafts?: DraftStore;
	/**
	 * After a save that wrote something (Blento: `refreshSite`/`contrail.notify`; atmo.social:
	 * `POST atmo.page/api/refresh`). Errors are logged, never shown as a failed save.
	 */
	afterSave?(result: SaveResult): Promise<void> | void;
}
