/**
 * What Kit reads from Tangled, normalized. Kit carries these few shapes itself instead of
 * depending on `@atcute/tangled`: the API's records are untyped (`unknown`) in the lexicons,
 * and the older `sh.tangled.string` snippet form is not in that package.
 */
export type { RecordWriter } from '../streamplace/types.js';

/**
 * Which servers named by records and links a read may contact: knots (git servers), PDSes and
 * `did:web` hosts. Whoever runs one sees who reads from it, and when.
 *
 * - `'tangled'`: only those Tangled and Bluesky run (`isTangledHost`): knots on
 *   `*.tangled.sh`, PDSes on `*.host.bsky.network` and `tngl.sh`.
 * - `'any'`: any public HTTPS host. For the app's own server.
 * - A function: whether to contact this origin.
 *
 * A read that needs a host left out throws `TangledHostError`.
 */
export type TangledHosts = 'tangled' | 'any' | ((origin: string) => boolean);

export type TangledReadOptions = {
	/** The request's `fetch`, e.g. SvelteKit's in a `load`, or a stub in tests. */
	fetch?: typeof fetch;
	signal?: AbortSignal;
	/** How long the whole read may take, in milliseconds. Defaults to 3000. */
	timeout?: number;
	/** Knots, PDSes and `did:web` hosts the read may contact. Defaults to `'tangled'`. */
	hosts?: TangledHosts;
};

/** An account as Tangled names it. */
export type TangledActor = {
	did: string;
	/** Missing when it is not known. */
	handle?: string;
	/** A picture on the image CDN (`configureAtproto({ cdn })`). */
	avatar?: string;
};

/** A repository named by owner and name, as an activity item or a commit names it. */
export type TangledRepoRef = {
	/** The repository's own DID. Missing for some older activity items. */
	did?: string;
	name: string;
	owner: TangledActor;
	url: string;
};

/**
 * Where a fork came from: another repository on Tangled, or one elsewhere. `url` is an HTTP(S)
 * address; a git URL of another form is left out.
 */
export type TangledForkSource =
	| { kind: 'tangled'; did: string; name?: string; owner?: TangledActor; url?: string }
	| { kind: 'external'; url?: string };

export type TangledRepo = TangledRepoRef & {
	did: string;
	description?: string;
	topics?: string[];
	website?: string;
	/** The largest language on the default branch. */
	language?: string;
	stars?: number;
	forks?: number;
	/** Open issues. */
	issues?: number;
	/** Open pull requests. */
	pulls?: number;
	defaultBranch?: string;
	/** The knot (git server) host. */
	knot?: string;
	createdAt?: string;
	/** Set for a fork. */
	source?: TangledForkSource;
};

/**
 * `completed` is an issue closed as done, `closed` one closed otherwise; `merged` a merged pull
 * request. `unknown`: a state Kit does not know.
 */
export type TangledIssueState = 'open' | 'closed' | 'completed' | 'merged' | 'unknown';

/** An issue or a pull request: on Tangled both are tickets, numbered in one sequence. */
export type TangledIssue = {
	uri: string;
	number: number;
	kind: 'issue' | 'pull';
	title: string;
	/** Markdown. */
	body?: string;
	state: TangledIssueState;
	author: TangledActor;
	repo: TangledRepo;
	comments?: number;
	/** Pull requests only. */
	targetBranch?: string;
	createdAt?: string;
	url: string;
};

export type TangledCommit = {
	sha: string;
	message: string;
	/** The first line of the message. */
	subject: string;
	/** `did` when the commit was made with a Tangled identity instead of an email. */
	author: { name: string; did?: string };
	date?: string;
	repo: TangledRepoRef;
	url: string;
};

/** Lines of a file in a repository. */
export type TangledFile = {
	repo: TangledRepoRef;
	ref: string;
	path: string;
	/** The lines shown: the linked ones, or the start of the file. */
	text: string;
	/** Line number of the first line in `text`. */
	start: number;
	/** Line number of the last line in `text`. */
	end: number;
	/** Lines in the whole file. */
	lines: number;
	/**
	 * Some of what was asked for is left out: lines past the caps (`MAX_CODE_LINES`,
	 * `MAX_CODE_BYTES`), or the ends of very long lines, which end in `…`.
	 */
	truncated: boolean;
	url: string;
};

/** A snippet ("string") in either of its record forms. */
export type TangledSnippet = {
	uri: string;
	author: TangledActor;
	/** The file name. */
	name: string;
	description?: string;
	/** At most `MAX_CODE_LINES` lines and `MAX_CODE_BYTES`. */
	text: string;
	/** Lines in the whole snippet. */
	lines: number;
	/** The text was cut, as for `TangledFile`. */
	truncated: boolean;
	createdAt?: string;
	/** The record it was read from: the current form, or the older inline one. */
	collection: 'org.tangled.snippet.string' | 'sh.tangled.string';
	url: string;
};

/** An issue or pull request someone opened, in their activity. */
export type TangledActivityItem = {
	uri: string;
	number: number;
	title: string;
	state: TangledIssueState;
	comments: number;
	createdAt: string;
	repo: TangledRepoRef;
	url: string;
};

/** One UTC calendar month of an account's activity. */
export type TangledActivityMonth = {
	/** The first moment of the month (ISO). */
	start: string;
	commits: number;
	/** Repositories committed to this month. */
	commitRepoCount: number;
	/** At most ten of them, busiest first, with their latest commits. */
	commitRepos: {
		repo: TangledRepoRef;
		commits: number;
		recent: { sha: string; subject: string }[];
	}[];
	/** Repositories created or forked this month. */
	repos: { repo: TangledRepoRef; kind: 'created' | 'forked'; description?: string }[];
	issues: TangledActivityItem[];
	pulls: TangledActivityItem[];
};

/** What `getActivity` reads. */
export type TangledActivityResult = {
	/** Newest first. */
	months: TangledActivityMonth[];
	/** Tangled stopped counting early; older items may be missing. */
	truncated: boolean;
};

/** The record that stars a repository (`org.tangled.feed.star`). */
export type TangledStarRecord = {
	$type: 'org.tangled.feed.star';
	subject: { $type: 'org.tangled.feed.star#repo'; identity: string };
	createdAt: string;
};
