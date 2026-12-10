/**
 * Blobs: the CID a PDS gives bytes, and what `copyOwnBlob` uploads for a blob that is already in
 * the owner's repository. Pure.
 *
 * `image` (the `reuploadBlob` task): the blob was stored under a type that is not an image, in
 * practice an SVG as `application/xml`. A PDS keeps the first type it saw for a CID, so the same
 * bytes uploaded again stay `application/xml`: an SVG gets a trailing newline, which gives it a
 * new CID, and is uploaded as `image/svg+xml`. A raster image goes up under its real type. The
 * type always comes from the bytes, never from what the record claimed.
 *
 * `video` (the `copyVideo` task): the bytes as they are, under the type they have.
 */
import { sha256 } from '@noble/hashes/sha2';
import { isSafeSvg } from '../../format/check.js';
import type { CopyRefusal } from '../../types/host.js';

export type { CopyRefusal };

/** Bytes with their type, as the save pipeline passes them around. */
export interface Bytes {
	bytes: Uint8Array;
	mimeType: string;
}

/** CIDv1, raw codec, sha-256, base32: what a PDS returns for an uploaded blob. */
export function blobCid(bytes: Uint8Array): string {
	const digest = sha256(bytes);
	const all = new Uint8Array(4 + digest.length);
	all.set([1, 0x55, 0x12, 0x20]);
	all.set(digest, 4);
	const alphabet = 'abcdefghijklmnopqrstuvwxyz234567';
	let out = 'b';
	let buffer = 0;
	let bits = 0;
	for (const byte of all) {
		buffer = (buffer << 8) | byte;
		bits += 8;
		while (bits >= 5) {
			out += alphabet[(buffer >> (bits - 5)) & 31];
			bits -= 5;
		}
	}
	if (bits > 0) out += alphabet[(buffer << (5 - bits)) & 31];
	return out;
}

/**
 * The most `copyOwnBlob` reads. Blento's copy is held in a Worker's memory (128 MB) about twice
 * while it is read and uploaded, so a video stops well below the lexicon's 100 MB.
 */
export const COPY_LIMIT = { image: 10_000_000, video: 40_000_000 } as const;

const starts = (bytes: Uint8Array, magic: number[], offset = 0) =>
	magic.every((value, index) => bytes[offset + index] === value);

function rasterType(bytes: Uint8Array): string | undefined {
	if (starts(bytes, [0x89, 0x50, 0x4e, 0x47])) return 'image/png';
	if (starts(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
	if (starts(bytes, [0x47, 0x49, 0x46, 0x38])) return 'image/gif';
	if (starts(bytes, [0x52, 0x49, 0x46, 0x46]) && starts(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
		return 'image/webp';
	}
	return undefined;
}

function videoType(bytes: Uint8Array): string | undefined {
	// ISO base media (MP4, MOV): a box named `ftyp` first.
	if (starts(bytes, [0x66, 0x74, 0x79, 0x70], 4)) return 'video/mp4';
	if (starts(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return 'video/webm';
	return undefined;
}

/** The raster type of these bytes, by their magic number; undefined for anything else. */
export const imageTypeOf = rasterType;

/** What a host's `copyOwnBlob` endpoint uploads for these bytes, or why it refuses. */
export function prepareCopy(
	bytes: Uint8Array,
	as: 'image' | 'video'
): Bytes | { refused: CopyRefusal } {
	if (bytes.length === 0) return { refused: 'missing' };
	if (bytes.length > COPY_LIMIT[as]) return { refused: 'tooLarge' };
	if (as === 'video') {
		const mimeType = videoType(bytes);
		return mimeType ? { bytes, mimeType } : { refused: 'unsupported' };
	}
	const raster = rasterType(bytes);
	if (raster) return { bytes, mimeType: raster };
	let text: string;
	try {
		text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		return { refused: 'unsupported' };
	}
	if (!/<svg[\s>]/i.test(text)) return { refused: 'unsupported' };
	if (!isSafeSvg(text)) return { refused: 'unsafe' };
	const out = new Uint8Array(bytes.length + 1);
	out.set(bytes);
	out[bytes.length] = 0x0a;
	return { bytes: out, mimeType: 'image/svg+xml' };
}
