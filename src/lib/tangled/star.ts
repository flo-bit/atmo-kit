import { isDid } from '@atcute/lexicons/syntax';
import type { RecordWriter, TangledStarRecord } from './types.js';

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
export async function unstarRepo(write: RecordWriter, uri: string): Promise<void> {
	if (!uri.includes(`/${STAR_COLLECTION}/`)) throw new Error('Not a star');
	await write.delete(uri);
}
