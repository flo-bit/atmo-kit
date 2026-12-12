import { isDid } from '@atcute/lexicons/syntax';
import type { RecordWriter, TangledStarRecord } from './types.js';
import { checkViewer, deleteMatching, recordKey, type ViewerRecords } from '../viewer-records.js';

export const STAR_COLLECTION = 'org.tangled.feed.star';

/** The record that stars a repository, by the repository's DID. */
export function starRecord(repo: string, createdAt = new Date().toISOString()): TangledStarRecord {
	if (!isDid(repo)) throw new Error('A repository is starred by its DID');
	return {
		$type: STAR_COLLECTION,
		subject: { $type: 'org.tangled.feed.star#repo', identity: repo },
		createdAt
	};
}

/** Stars a repository in the viewer's repository through the app's writer; returns the URI. */
export async function starRepo(write: RecordWriter, repo: string): Promise<string> {
	const { uri } = await write.create(STAR_COLLECTION, starRecord(repo));
	return uri;
}

/** Takes a star back, by the URI `starRepo` or `getStar` gave. */
export async function unstarRepo(write: RecordWriter, uri: string, repo?: string): Promise<void> {
	if (!uri.includes(`/${STAR_COLLECTION}/`)) throw new Error('Not a star');
	if (repo !== undefined && 'deleteStar' in write && typeof write.deleteStar === 'function')
		await write.deleteStar(uri, repo);
	else await write.delete(uri);
}

export type StarAdapter = Omit<ViewerRecords<TangledStarRecord>, 'list' | 'changed'>;

/** A StarButton writer scoped to a single sign-in. Verify the indexed star against the PDS. */
export function createStarWriter(
	viewer: StarAdapter
): RecordWriter & { deleteStar(uri: string, repo?: string): Promise<void> } {
	const deleteStar = (uri: string, repo?: string) =>
		deleteMatching(viewer, STAR_COLLECTION, uri, (value) => {
			const star = value as Partial<TangledStarRecord> | null;
			return (
				star?.$type === STAR_COLLECTION &&
				star.subject?.$type === 'org.tangled.feed.star#repo' &&
				isDid(star.subject.identity) &&
				(repo === undefined || star.subject.identity === repo)
			);
		});
	return {
		async create(collection, value) {
			checkViewer(viewer);
			const star = value as Partial<TangledStarRecord>;
			if (
				collection !== STAR_COLLECTION ||
				star.$type !== STAR_COLLECTION ||
				star.subject?.$type !== 'org.tangled.feed.star#repo'
			)
				throw new Error('Not a star');
			const record = starRecord(star.subject.identity, star.createdAt);
			const made = await viewer.create({ repo: viewer.did, collection, record });
			checkViewer(viewer);
			if (!recordKey(made.uri, viewer.did, collection))
				throw new Error('Could not verify saved star');
			return made;
		},
		delete: deleteStar,
		deleteStar
	};
}
