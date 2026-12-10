// Examples for the Tangled components, read from the recordings with Kit's own readers.
import {
	getActivity,
	getCommit,
	getFile,
	getIssue,
	getRepo,
	getRepos,
	getSnippet,
	type RecordWriter,
	type TangledRepo
} from '#lib/tangled-data.js';
import { recordedFetch } from './fixtures.js';

export const viewer = 'did:plc:qfpnj4og54vl56wngdriaxug';
const fork = 'did:plc:2t4zbwdaozkeqiroevv3onaj';

/** Recorded answers, plus "no star" for the fork, so the examples never reach the network. */
export const examplesFetch = recordedFetch({
	[`GET https://api.tangled.org/xrpc/org.tangled.feed.getStar?actor=${viewer}&subject=${fork}`]: {
		status: 404,
		body: { error: 'RecordNotFound' }
	}
});

/** A pretend repository: stars are kept for a moment, then forgotten. */
export function demoWriter(fail: () => boolean): RecordWriter {
	let count = 0;
	return {
		async create(collection) {
			await new Promise((resolve) => setTimeout(resolve, 400));
			if (fail()) throw new Error('Demo failure');
			return { uri: `at://${viewer}/${collection}/demo${++count}` };
		},
		async delete() {
			await new Promise((resolve) => setTimeout(resolve, 400));
			if (fail()) throw new Error('Demo failure');
		}
	};
}

const options = { fetch: examplesFetch };
const withAvatar = (repo: TangledRepo | null, avatar?: string) =>
	repo && { ...repo, owner: { ...repo.owner, avatar } };

/** Everything the examples show. Pictures are local, never the image CDN. */
export async function tangledExamples(avatar: string) {
	const [core, jacquard, chroma, list, open, merged, closed, commit, file, snippet, activity] =
		await Promise.all([
			getRepo('tangled.org', 'core', options),
			getRepo('oppi.li', 'jacquard-fork', options),
			getRepo('oppi.li', 'chroma', options),
			getRepos('oppi.li', { limit: 6 }, options),
			getIssue('tangled.org', 'core', 4929, options),
			getIssue('tangled.org', 'core', 4937, options),
			getIssue('tangled.org', 'core', 4894, options),
			getCommit('tangled.org', 'core', 'c974f84', options),
			getFile('tangled.org', 'core', 'master', 'flake.nix', { start: 10, end: 34 }, options),
			getSnippet('oppi.li', '3lvy2qbitmw22', options),
			getActivity('oppi.li', { months: 3 }, options)
		]);
	return {
		core: withAvatar(core, avatar)!,
		jacquard: withAvatar(jacquard)!,
		chroma: withAvatar(chroma)!,
		repos: list.repos.map((repo) => withAvatar(repo)!),
		open: open!,
		merged: merged!,
		closed: closed!,
		commit: commit!,
		file: file!,
		snippet: snippet!,
		activity
	};
}
