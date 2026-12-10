/**
 * `saveDocument(host, doc)`: the save pipeline behind the host's gates (spec §2.1, §2.7, §4.3).
 *
 * 1. **Gates**, before anything is read or written: the host can write (`putRecord`),
 *    `canWrite()` (the kill switch), a signed-in viewer who owns the document
 *    (`doc.did === viewer.did`), and no site over legacy records without `host.legacy`.
 * 2. **Snapshot.** The pipeline works on a copy taken here; edits made to `doc` meanwhile stay
 *    unsaved (`SaveResult.pending`).
 * 3. The pipeline (`saveSite`): tasks, checks (with `host.forbiddenRecords`), pages with
 *    `swapRecord`, `site/self` last, deleted pages. Every write names `repo: doc.did`; the core
 *    checks it again right before each call.
 * 4. `afterSave` when something was written; its errors are logged, never a failed save.
 *
 * The result says what happened; `saveDocument` never throws for a refused or failed save.
 */
import type { PageHost } from '../../types/host.js';
import type { BlobRef, PageDocument } from '../../types/records.js';
import type { SaveError, SaveResult } from '../../types/save.js';
import {
	CHANGED_ELSEWHERE,
	hasUnsent,
	isChanged,
	isMigrated,
	PAGE,
	SITE,
	saveSite
} from './save.js';
import type { SaveIO, SiteSaveResult } from './save.js';
import { copyRefusalFor, WriteError, type WriteIO } from './tasks.js';

/** The collections of legacy (Blento) sites. One record is enough to call a repository legacy. */
export const LEGACY_PROBE = 'app.blento.page';
const LEGACY_CARD = 'app.blento.card';

/**
 * A refusal the person should see (spec §2.1). Hosts throw it from repository writes; its message
 * is shown as is. `name` is what `isPageSaveError` checks, so one thrown by another copy of the kit
 * is recognised too.
 */
export class PageSaveError extends Error {
	constructor(message: string, options?: ErrorOptions) {
		super(message, options);
		this.name = 'PageSaveError';
	}
}

export function isPageSaveError(e: unknown): e is PageSaveError {
	return e instanceof Error && e.name === 'PageSaveError';
}

/**
 * Whether this repository has a legacy site: `app.blento.*` records and no `page.atmo.site/self`.
 * Reads `app.blento.page` and `app.blento.card` with `limit: 1`. A failed read throws: an unknown
 * answer must not count as "no legacy records".
 */
export async function hasLegacyRecords(host: Pick<PageHost, 'repo'>, did: string) {
	for (const collection of [LEGACY_PROBE, LEGACY_CARD]) {
		if ((await host.repo.listRecords(did, collection, { limit: 1 })).length) return true;
	}
	return false;
}

/** Why this host and viewer cannot save `doc`, or null when they can. Reads nothing but `canWrite`. */
export async function writeBlock(
	host: PageHost,
	doc: Pick<PageDocument, 'did'>
): Promise<Extract<SaveError, { kind: 'blocked' }> | null> {
	if (!host.repo.putRecord) {
		return { kind: 'blocked', reason: 'readOnly', message: 'This app cannot save pages.' };
	}
	let allowed: boolean;
	try {
		allowed = host.canWrite ? await host.canWrite() : true;
	} catch {
		allowed = false;
	}
	if (!allowed) {
		return { kind: 'blocked', reason: 'canWrite', message: 'Saving is turned off right now.' };
	}
	if (!host.viewer) {
		return { kind: 'blocked', reason: 'owner', message: 'Sign in to save.' };
	}
	if (host.viewer.did !== doc.did) {
		return { kind: 'blocked', reason: 'owner', message: 'You can only save your own site.' };
	}
	return null;
}

const legacyBlock: Extract<SaveError, { kind: 'blocked' }> = {
	kind: 'blocked',
	reason: 'legacy',
	message: 'This site was made with the older editor. Edit it on atmo.page.'
};

/** Raised in the browser before the host's write is called with a repository it must not name. */
function checkRepo(host: PageHost, doc: PageDocument, repo: string) {
	if (repo !== doc.did || host.viewer?.did !== repo) {
		throw new WriteError('write', 'This save names another repository; nothing was written.');
	}
}

const statusOf = (err: unknown) => (err as { status?: unknown } | undefined)?.status;
const nameOf = (err: unknown) => {
	const error = (err as { error?: unknown; body?: { error?: unknown } } | undefined) ?? {};
	return String(error.error ?? error.body?.error ?? (err instanceof Error ? err.message : ''));
};
/** A failed `swapRecord`, as PDSs and clients report it. */
const isSwapFailure = (err: unknown) =>
	statusOf(err) === 409 || /InvalidSwap|swap/i.test(nameOf(err));

function writeFailure(err: unknown, fallback: string): WriteError {
	if (err instanceof WriteError) return err;
	if (isSwapFailure(err)) return new WriteError('conflict', CHANGED_ELSEWHERE);
	if (isPageSaveError(err)) return new WriteError('write', err.message);
	return new WriteError('write', fallback);
}

const toBytes = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());
const toBlob = (bytes: Uint8Array, mimeType: string) =>
	new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mimeType });

/** The host as the pipeline's `SaveIO`, with `repo` on every write. */
export function hostIO(
	host: PageHost,
	doc: PageDocument,
	opts: { now?: () => string; resolveHandle?: (handle: string) => Promise<string | null> } = {}
): SaveIO {
	const did = doc.did;
	const repo = host.repo;
	const images = host.images;
	const io: SaveIO & WriteIO = {
		canUpload: !!repo.uploadBlob,
		async resolveHandle(handle) {
			if (!opts.resolveHandle) {
				throw new WriteError('task', `Could not look up ${handle}. Try again.`);
			}
			return opts.resolveHandle(handle);
		},
		async fetchImage(url) {
			if (!images.fetchExternal) return null;
			const blob = await images.fetchExternal(url);
			if (!blob) return null;
			const mimeType = blob.type.split(';')[0].trim().toLowerCase();
			return mimeType.startsWith('image/') ? { bytes: await toBytes(blob), mimeType } : null;
		},
		async prepareImage(image) {
			// A canvas would keep only the first frame of an animation.
			if (!images.prepare || image.mimeType === 'image/gif') return image;
			try {
				const { bytes, aspectRatio } = await images.prepare(toBlob(image.bytes, image.mimeType));
				return {
					bytes: await toBytes(bytes),
					mimeType: bytes.type || image.mimeType,
					...(aspectRatio ? { aspectRatio } : {})
				};
			} catch {
				return image;
			}
		},
		async uploadBlob(image) {
			if (!repo.uploadBlob) throw new WriteError('task', 'This app cannot upload files.');
			checkRepo(host, doc, did);
			try {
				return await repo.uploadBlob({
					repo: did,
					bytes: toBlob(image.bytes, image.mimeType),
					mimeType: image.mimeType
				});
			} catch (err) {
				throw new WriteError('task', isPageSaveError(err) ? err.message : 'Could not upload.');
			}
		},
		async copyOwnBlob(cid, as) {
			if (!images.copyOwnBlob) return { refused: 'missing' };
			try {
				const result = await images.copyOwnBlob({ cid, as });
				if (!result) return { refused: 'rejected' };
				return result as BlobRef | { refused: 'missing' };
			} catch (err) {
				const refused = copyRefusalFor(err, as);
				if (!refused) throw writeFailure(err, 'Could not copy a file. Try again.');
				return { refused };
			}
		},
		async recordCid(collection, rkey) {
			try {
				return (await repo.getRecord(did, collection, rkey))?.cid ?? null;
			} catch {
				throw new WriteError('write', 'Could not read the site. Try again.');
			}
		},
		async putRecord(input) {
			checkRepo(host, doc, did);
			try {
				return await repo.putRecord!({ repo: did, ...input });
			} catch (err) {
				throw writeFailure(err, 'Could not save. Try again.');
			}
		},
		async deleteRecord(input) {
			if (!repo.deleteRecord) {
				throw new WriteError('write', 'This app cannot delete pages.');
			}
			checkRepo(host, doc, did);
			try {
				await repo.deleteRecord({ repo: did, ...input });
			} catch (err) {
				throw writeFailure(err, 'Could not delete the page. Try again.');
			}
		},
		now: opts.now ?? (() => new Date().toISOString())
	};
	return io;
}

function toSaveError(err: unknown, doc: PageDocument): SaveError {
	if (!(err instanceof WriteError)) {
		return { kind: 'write', message: isPageSaveError(err) ? err.message : 'Could not save.' };
	}
	switch (err.kind) {
		case 'invalid':
			return { kind: 'invalid', message: err.message, problems: err.details };
		case 'task':
			return { kind: 'task', message: err.message };
		case 'conflict': {
			const record = err.record;
			const site = record?.collection === SITE;
			return {
				kind: 'conflict',
				message: err.message,
				pages: record?.collection === PAGE ? [record.rkey] : [],
				site: site || (!record && !isMigrated(doc))
			};
		}
		default:
			return { kind: 'write', message: err.message };
	}
}

export interface SaveDocumentOptions {
	onstep?: (step: string) => void;
	/** For tests: the clock of `updatedAt`. */
	now?: () => string;
	/**
	 * Resolves a handle to a DID for `resolveHandle` tasks. Default: none, and those tasks stop
	 * the save. `page-load` passes one built on `page-sources`.
	 */
	resolveHandle?: (handle: string) => Promise<string | null>;
	/**
	 * Swap targets to use instead of the CIDs `doc` holds: Overwrite after a conflict (E4e) passes
	 * the CIDs it just read. Keys are `collection/rkey`; null means "must not exist".
	 */
	swapTo?: Record<string, string | null>;
}

export interface SaveDocumentOutcome {
	result: SaveResult;
	/**
	 * The document as saved: CIDs updated, tasks done, deleted pages gone. Absent when the gates
	 * stopped the save before the snapshot. The caller rebases edits made meanwhile onto it.
	 */
	saved?: PageDocument;
}

/**
 * Saves `doc` for `host`. `doc` is not changed: the pipeline runs on a snapshot, returned as
 * `saved`. Never throws for a refused or failed save; see `result.error`.
 */
export async function saveDocument(
	host: PageHost,
	doc: PageDocument,
	options: SaveDocumentOptions = {}
): Promise<SaveDocumentOutcome> {
	const empty = (): SaveResult => ({ written: [], deleted: [], simplified: [] });
	const blocked = await writeBlock(host, doc);
	if (blocked) return { result: { ...empty(), error: blocked } };

	// A site that is not stored yet over legacy records needs the host's migration (§2.7). Not
	// trusted from `doc.origin`: a host that skipped the probe would make it `blank`.
	if (!isMigrated(doc) && !host.legacy) {
		try {
			if (doc.origin === 'legacy' || (await hasLegacyRecords(host, doc.did))) {
				return { result: { ...empty(), error: legacyBlock } };
			}
		} catch {
			return {
				result: {
					...empty(),
					error: { kind: 'write', message: 'Could not read the site. Try again.' }
				}
			};
		}
	}

	// Missing essentials stop the save before any write (§4.3): a page to delete that may exist
	// in the repository needs `deleteRecord`, or the pages and site would be written first and the
	// "deleted" page left in place.
	const mayExist = doc.deleted.some((entry) => entry.cid !== null || !isMigrated(doc));
	if (mayExist && !host.repo.deleteRecord) {
		return {
			result: {
				...empty(),
				error: { kind: 'blocked', reason: 'readOnly', message: 'This app cannot delete pages.' }
			}
		};
	}

	const before = JSON.stringify(doc);
	const snapshot = structuredClone(doc);
	// Overwrite: swap on the CIDs read now, but only for records this document changed (against
	// the CID it loaded them with) or deletes. An untouched record keeps its CID and is not written,
	// so another tab's newer version of it stays.
	for (const [key, cid] of Object.entries(options.swapTo ?? {})) {
		const [collection, rkey] = key.split('/');
		if (collection === SITE && rkey === 'self' && isChanged(snapshot.site)) snapshot.site.cid = cid;
		const page = snapshot.pages.find((entry) => entry.rkey === rkey);
		if (collection === PAGE && page && isChanged(page)) page.cid = cid;
		const gone = snapshot.deleted.find((entry) => entry.rkey === rkey);
		if (collection === PAGE && gone) gone.cid = cid;
	}
	const progress: SiteSaveResult = { written: [], deleted: [], skipped: [] };
	const io = hostIO(host, snapshot, options);
	let error: SaveError | undefined;
	try {
		await saveSite(snapshot, io, {
			onstep: options.onstep,
			forbiddenRecords: host.forbiddenRecords,
			progress
		});
	} catch (err) {
		error = toSaveError(err, snapshot);
	}
	const result: SaveResult = {
		written: progress.written,
		deleted: progress.deleted,
		simplified: progress.skipped,
		...(error ? { error } : {})
	};
	// Edits made to `doc` while the save ran are not in the repository yet.
	if (JSON.stringify(doc) !== before || (!error && hasUnsent(snapshot))) result.pending = true;
	if (result.written.length || result.deleted.length) {
		try {
			await host.afterSave?.(result);
		} catch (err) {
			console.warn('afterSave:', err);
		}
	}
	return { result, saved: snapshot };
}
