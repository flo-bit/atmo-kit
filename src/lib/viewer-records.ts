import { isCanonicalResourceUri, isDid, parseCanonicalResourceUri } from '@atcute/lexicons/syntax';

export type ListedRecord = { uri: string; cid?: string; value: unknown };
type Target = { repo: string; collection: string };
type Key = Target & { rkey: string };

/** Bound to one sign-in, not just one DID. The app supplies authenticated PDS calls. */
export type ViewerRecords<Record> = {
	did: string;
	current(): boolean;
	changed?(): void;
	list(
		input: Target & { limit: number; cursor?: string }
	): Promise<{ records: ListedRecord[]; cursor?: string }>;
	get(input: Key): Promise<ListedRecord>;
	create(input: Target & { record: Record; rkey?: string }): Promise<{ uri: string; cid?: string }>;
	delete(input: Key & { swapRecord: string }): Promise<unknown>;
};

export function checkViewer(viewer: Pick<ViewerRecords<never>, 'did' | 'current'>) {
	if (!isDid(viewer.did) || !viewer.current()) throw new Error('Account changed');
}

export function recordKey(uri: string, did: string, collection: string) {
	if (typeof uri !== 'string' || !isCanonicalResourceUri(uri)) return;
	const parts = parseCanonicalResourceUri(uri);
	if (parts.repo === did && parts.collection === collection) return parts.rkey;
}

/** Absence is meaningful only after a complete scan of the viewer's collection. */
export async function scan(
	viewer: Pick<ViewerRecords<never>, 'did' | 'current' | 'list'>,
	collection: string
) {
	const records: ListedRecord[] = [];
	let cursor: string | undefined;
	for (let page = 0; page < 10; page++) {
		checkViewer(viewer);
		const result = await viewer.list({ repo: viewer.did, collection, limit: 100, cursor });
		checkViewer(viewer);
		if (result.records.length > 100) throw new Error('Oversized records page');
		records.push(...result.records);
		cursor = result.cursor;
		if (!cursor) return records;
	}
	throw new Error('Too many records to verify this action');
}

/** Bind a deletion to the exact viewer record and subject, even when an index supplied only a URI. */
export async function deleteMatching(
	viewer: Pick<ViewerRecords<never>, 'did' | 'current' | 'get' | 'delete'>,
	collection: string,
	uri: string,
	matches: (value: unknown) => boolean
) {
	checkViewer(viewer);
	const rkey = recordKey(uri, viewer.did, collection);
	if (!rkey) throw new Error('Not your record');
	const input = { repo: viewer.did, collection, rkey };
	const fresh = await viewer.get(input);
	checkViewer(viewer);
	if (fresh.uri !== uri || !matches(fresh.value))
		throw Object.assign(new Error('Record changed'), { error: 'InvalidSwap' });
	if (typeof fresh.cid !== 'string' || !fresh.cid) throw new Error('Missing record CID');
	await viewer.delete({ ...input, swapRecord: fresh.cid });
	checkViewer(viewer);
}
