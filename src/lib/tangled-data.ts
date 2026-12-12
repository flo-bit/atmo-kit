/**
 * Tangled types, link parsing and reads. No Svelte or CSS, so it is safe on the server. Reads
 * go to Tangled's API and the AppView and, where they must, to a repository's knot or a
 * snippet author's PDS (see `hosts`), with the caller's `fetch` and `signal`. Apps own
 * sessions and writing.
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
export { TANGLED_API, TangledError, TangledHostError, isTangledHost } from './tangled/http.js';
export {
	MAX_CODE_BYTES,
	MAX_CODE_LINES,
	getActivity,
	getCommit,
	getFile,
	getIssue,
	getRepo,
	getRepos,
	getSnippet,
	getStar,
	readTangledLink,
	resolveDid,
	type TangledLinkData
} from './tangled/api.js';
export {
	STAR_COLLECTION,
	starRecord,
	starRepo,
	unstarRepo,
	createStarWriter,
	type StarAdapter
} from './tangled/star.js';
