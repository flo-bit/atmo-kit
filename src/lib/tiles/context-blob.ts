import { CODEC_DCBOR, CODEC_RAW, create, fromString, toString } from '@atcute/cid';
import { isCanonicalResourceUri } from '@atcute/lexicons/syntax';

/** A host-selected image, never a general purpose fetcher. */
export type TileContextBlob = {
	uri: string;
	recordCid: string;
	cid: string;
	mimeType: string;
	size: number;
	/** Recheck access and version, bound the download and respect cancellation. */
	get: (signal: AbortSignal) => Promise<Blob>;
};

const MAX_BYTES = 5 * 1024 * 1024;
const types = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'];
type Data = Record<string, unknown>;

function canonicalCid(input: string, codec: number) {
	if (typeof input !== 'string' || input.length !== 59) return false;
	try {
		const cid = fromString(input);
		return cid.codec === codec && toString(cid) === input;
	} catch {
		return false;
	}
}

// Search the serialized projection, not the original record or any other params.
function references(value: unknown, blob: TileContextBlob, depth = 0): boolean {
	if (!value || typeof value !== 'object' || depth > 16) return false;
	const item = value as Data;
	if (item.$type !== 'blob')
		return Object.values(item).some((child) => references(child, blob, depth + 1));
	const ref = item.ref as Data | undefined;
	return (
		Object.keys(item).length === 4 &&
		ref?.$link === blob.cid &&
		Object.keys(ref).length === 1 &&
		item.mimeType === blob.mimeType &&
		item.size === blob.size
	);
}

// The caller has already checked the complete trusted event binding for Space URIs.
export function contextBlob(
	blob: TileContextBlob | undefined,
	params: Data,
	trustedEvent: boolean,
	declared: string[],
	author?: string
) {
	if (!blob || typeof blob.get !== 'function') return;
	const { uri, recordCid, cid, mimeType, size, get } = blob;
	const value = params.value as Data | undefined;
	if (
		uri !== params.record ||
		recordCid !== params.cid ||
		!canonicalCid(recordCid, CODEC_DCBOR) ||
		!canonicalCid(cid, CODEC_RAW) ||
		!Number.isSafeInteger(size) ||
		size <= 0 ||
		size > MAX_BYTES ||
		!types.includes(mimeType) ||
		(!trustedEvent && (params.space !== undefined || !isCanonicalResourceUri(uri)))
	)
		return;
	const [rkey, collection, repo] = uri.split('/').reverse();
	if (value?.$type !== collection || !references(value, blob)) return;
	const base = `repo:${collection}?action=read`;
	const scope = declared.find(
		(s) =>
			s === base ||
			(!trustedEvent &&
				(s === `${base}&repos=${repo}&rkey=${rkey}` ||
					(repo === author && s === `${base}&repos=author&rkey=${rkey}`)))
	);
	if (scope) return { scope, uri, recordCid, cid, mimeType, size, get };
}

function imageType(bytes: Uint8Array) {
	const header = String.fromCharCode(...bytes.subarray(0, 16));
	if (header.startsWith('\xff\xd8\xff')) return 'image/jpeg';
	if (header.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
	if (/^GIF8[79]a/.test(header)) return 'image/gif';
	if (header.startsWith('RIFF') && header.startsWith('WEBP', 8)) return 'image/webp';
	if (header.startsWith('ftypavif', 4) || header.startsWith('ftypavis', 4)) return 'image/avif';
}

export async function verifiedImage(blob: TileContextBlob, signal: AbortSignal) {
	signal.throwIfAborted();
	const result = await blob.get(signal);
	signal.throwIfAborted();
	if (!(result instanceof Blob) || result.size !== blob.size || result.type !== blob.mimeType)
		throw new Error('Invalid image');
	const bytes = new Uint8Array(await result.arrayBuffer());
	signal.throwIfAborted();
	if (
		bytes.length !== blob.size ||
		imageType(bytes) !== blob.mimeType ||
		toString(await create(CODEC_RAW, bytes)) !== blob.cid
	)
		throw new Error('Invalid image');
	signal.throwIfAborted();
	// Never forward a File (name, timestamps) or other adapter-owned metadata.
	const image = new Blob([bytes], { type: blob.mimeType });
	const bitmap = await createImageBitmap(image, { resizeWidth: 1, resizeHeight: 1 });
	bitmap.close();
	return image;
}
