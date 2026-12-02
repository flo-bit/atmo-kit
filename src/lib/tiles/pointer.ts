/** The record collection a tile's manifest lives in. */
export const TILE_COLLECTION = 'ing.dasl.masl';

/** A tile named by the DID of its author, never by a handle. */
export type TilePointer = {
	/** `at://<did>/ing.dasl.masl/<rkey>`, rebuilt from its parts. */
	uri: string;
	did: string;
	rkey: string;
	/** The CID of the record that was pointed at, when the pointer carries a valid one. */
	cid?: string;
};

const DID_PLC = /^did:plc:[a-z2-7]{24}$/;
// As AT allows it: a host name and nothing more (no port, no path).
const DID_WEB =
	/^did:web:(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
const RKEY = /^[A-Za-z0-9._:~-]{1,512}$/;
const CID = /^b[a-z2-7]{50,120}$/;

/** Whether `value` is a DID a tile can be loaded from (`did:plc`, or `did:web` on a bare host). */
export const isTileDid = (value: unknown): value is string =>
	typeof value === 'string' && (DID_PLC.test(value) || DID_WEB.test(value));

/**
 * Reads a pointer to a tile: an at-URI, or a strongRef (`{ uri, cid }`) as mu writes it into
 * a post's link card (`external.tile`).
 *
 * Only a pointer whose repo is a DID is accepted. A handle would have to be resolved, and
 * whoever answers for it can name another account each time it is asked: the account that is
 * checked and shown would not have to be the one whose code runs. Nothing but the plain
 * address is accepted either (no query, where the loader would read expectations of the
 * author's own writing).
 */
export function parseTilePointer(value: unknown): TilePointer | null {
	const ref = typeof value === 'string' ? { uri: value } : value;
	if (!ref || typeof ref !== 'object') return null;
	const { uri, cid } = ref as { uri?: unknown; cid?: unknown };
	if (typeof uri !== 'string' || !uri.startsWith('at://')) return null;
	const parts = uri.slice(5).split('/');
	if (parts.length !== 3) return null;
	const [did, collection, rkey] = parts;
	if (!isTileDid(did) || collection !== TILE_COLLECTION) return null;
	if (!RKEY.test(rkey) || rkey === '.' || rkey === '..') return null;
	return {
		uri: `at://${did}/${TILE_COLLECTION}/${rkey}`,
		did,
		rkey,
		...(typeof cid === 'string' && CID.test(cid) ? { cid } : {})
	};
}
