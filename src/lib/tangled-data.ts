/**
 * Tangled types, link parsing and reads. No Svelte or CSS, so it is safe on the server. Reads
 * go to Tangled's API, the repository's knot and, for snippets, the author's PDS, with the
 * caller's `fetch` and `signal`. Apps own sessions and writing.
 */
export { configureAtproto } from './events/atproto-helpers.js';
export type * from './tangled/types.js';
export {
	parseTangledLink,
	parseTangledLines,
	tangledUrl,
	type TangledLines,
	type TangledLink,
	type TangledLinkTarget
} from './tangled/links.js';
export { TANGLED_API, TangledError, resolveDid } from './tangled/http.js';
export {
	MAX_FILE_LINES,
	getActivity,
	getCommit,
	getFile,
	getIssue,
	getRepo,
	getRepos,
	getSnippet,
	getStar,
	readTangledLink,
	type TangledLinkData
} from './tangled/api.js';
export { STAR_COLLECTION, starRecord, starRepo, unstarRepo } from './tangled/star.js';
