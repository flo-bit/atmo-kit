import { isCid, isDid, isRecordKey } from '@atcute/lexicons/syntax';
import { cdnUrl } from '../events/atproto-helpers.js';
import { safeHttpUrl } from '../urls.js';
import {
	api,
	apiPost,
	getJson,
	getText,
	knotOrigin,
	pdsOf,
	remember,
	resolveDid,
	withParams
} from './http.js';
import { tangledUrl, type TangledLines, type TangledLink } from './links.js';
import type {
	TangledActivity,
	TangledActivityItem,
	TangledActivityMonth,
	TangledActor,
	TangledCommit,
	TangledFile,
	TangledForkSource,
	TangledIssue,
	TangledIssueState,
	TangledReadOptions,
	TangledRepo,
	TangledRepoRef,
	TangledSnippet
} from './types.js';

type Json = Record<string, unknown>;
const object = (value: unknown): Json =>
	value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {};
const text = (value: unknown): string | undefined =>
	typeof value === 'string' && value ? value : undefined;
const count = (value: unknown): number | undefined =>
	typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
/** The DID an at-URI names: `at://<did>/…`. */
const uriDid = (uri: unknown) => {
	const did = typeof uri === 'string' ? /^at:\/\/([^/]+)\//.exec(uri)?.[1] : undefined;
	return did && isDid(did) ? did : undefined;
};
const uriRkey = (uri: unknown) =>
	typeof uri === 'string' ? /^at:\/\/[^/]+\/[^/]+\/([^/?#]+)$/.exec(uri)?.[1] : undefined;

const VIEW = 'org.tangled.repo.defs#repoViewBasic';
const SOURCE = 'org.tangled.repo.manifest:.';
const TICKET = 'org.tangled.track.ticket';
export const SNIPPET_COLLECTION = 'org.tangled.snippet.string';
export const OLD_SNIPPET_COLLECTION = 'sh.tangled.string';

/** An avatar on the image CDN, from the blob's CID in the account's profile. */
function avatarOf(did: string, actor: Json): string | undefined {
	const cid = actor.avatarCid;
	if (typeof cid === 'string' && isCid(cid) && /^[a-z0-9]+$/i.test(cid))
		return `${cdnUrl()}/img/avatar_thumbnail/plain/${did}/${cid}@jpeg`;
	return safeHttpUrl(actor.avatar) ?? undefined;
}

function actorOf(value: unknown): TangledActor | undefined {
	const actor = object(value);
	const did = text(actor.did);
	if (!did || !isDid(did)) return undefined;
	const handle = text(actor.handle);
	const avatar = avatarOf(did, actor);
	return {
		did,
		...(handle && handle !== 'handle.invalid' ? { handle } : {}),
		...(avatar ? { avatar } : {})
	};
}

const ownerSegment = (owner: TangledActor) => owner.handle ?? owner.did;
/** The handle a reader was given, which it resolved: a handle Tangled did not send. */
const handleOf = (actor: string) => (isDid(actor) ? undefined : actor.toLowerCase());
const repoUrl = (owner: TangledActor, name: string) =>
	tangledUrl({ kind: 'repo', owner: ownerSegment(owner), repo: name });

/** A repository from Tangled's `repoViewBasic`. */
function repoFromView(value: unknown): TangledRepo | null {
	const view = object(value);
	const did = text(view.did);
	const name = text(view.slug);
	const owner = actorOf(view.owner);
	if (!did || !isDid(did) || !name || !owner) return null;
	return {
		did,
		name,
		owner,
		url: repoUrl(owner, name),
		...stats(view),
		...(text(view.description) ? { description: text(view.description) } : {}),
		...(text(view.createdAt) ? { createdAt: text(view.createdAt) } : {})
	};
}

type Stats = Pick<TangledRepo, 'language' | 'stars' | 'forks' | 'issues' | 'pulls'>;

/** The counts Tangled has; missing ones are left out. */
function stats(view: Json): Stats {
	const values = {
		language: text(view.primaryLanguage),
		stars: count(view.starCount),
		forks: count(view.forkCount),
		issues: count(view.openIssueCount),
		pulls: count(view.openPullCount)
	};
	return Object.fromEntries(
		Object.entries(values).filter(([, value]) => value !== undefined)
	) as Stats;
}

type Enriched = Record<string, Record<string, Record<string, unknown>>>;
const viewIn = (data: unknown, key: string | undefined) =>
	key ? object(object(object(data)[key])[SOURCE])[VIEW] : undefined;

/** A repository record (`org.tangled.repo.manifest`), with what `enrichResponse` added. */
function repoFromRecord(item: unknown, data: unknown, handle?: string): TangledRepo | null {
	const { uri, value, knot, defaultBranch } = object(item);
	const record = object(value);
	const declaration = object(record.declaration);
	const did = uriDid(uri);
	const name = text(declaration.name);
	const ownerDid = text(declaration.owner);
	if (!did || !name || !ownerDid || !isDid(ownerDid) || record.visibility === 'private')
		return null;
	const view = object(viewIn(data, text(uri)) ?? viewIn(data, did));
	const viewed = actorOf(view.owner);
	const owner: TangledActor =
		viewed?.did === ownerDid ? viewed : { did: ownerDid, ...(handle ? { handle } : {}) };
	const topics = list(record.topics).filter((topic): topic is string => typeof topic === 'string');
	const website = safeHttpUrl(record.website);
	const source = sourceOf(record.source, data);
	return {
		did,
		name,
		owner,
		url: repoUrl(owner, name),
		...stats(view),
		...(text(record.description) ? { description: text(record.description) } : {}),
		...(topics.length ? { topics } : {}),
		...(website ? { website } : {}),
		...(text(defaultBranch) ? { defaultBranch: text(defaultBranch) } : {}),
		...(text(knot) ? { knot: text(knot) } : {}),
		...(text(record.createdAt) ? { createdAt: text(record.createdAt) } : {}),
		...(source ? { source } : {})
	};
}

function sourceOf(value: unknown, data: unknown): TangledForkSource | undefined {
	const source = object(value);
	const did = text(source.did);
	if (did && isDid(did)) {
		const parent = repoFromView(viewIn(data, did));
		return parent
			? { kind: 'tangled', did, name: parent.name, owner: parent.owner, url: parent.url }
			: { kind: 'tangled', did };
	}
	const url = text(source.uri);
	return url ? { kind: 'external', url } : undefined;
}

const enrich = (targets: string[]) => [{ source: SOURCE, type: VIEW, targets }];

/**
 * A repository by owner (handle or DID) and name, with its stars, language, forks and open
 * issues and pull requests where Tangled has them. Null when there is no such repository.
 */
export async function getRepo(
	owner: string,
	name: string,
	options: TangledReadOptions = {}
): Promise<TangledRepo | null> {
	const did = await resolveDid(owner, options);
	if (!did) return null;
	// The other readers start here too, to find the repository's DID and knot.
	return remember(options, `repo:${did}/${name.toLowerCase()}`, async (current) => {
		const result = await apiPost<{ output?: unknown; data?: Enriched }>(
			'org.tangled.query.enrichResponse',
			{
				xrpc: 'org.tangled.repo.getRepoByName',
				params: { owner: did, name },
				enrich: enrich(['uri', 'value.source.did'])
			},
			current
		);
		return result ? repoFromRecord(result.output, result.data, handleOf(owner)) : null;
	});
}

/** An account's public repositories, newest first, with the same details as `getRepo`. */
export async function getRepos(
	actor: string,
	params: { limit?: number; cursor?: string } = {},
	options: TangledReadOptions = {}
): Promise<{ repos: TangledRepo[]; cursor?: string }> {
	const did = await resolveDid(actor, options);
	if (!did) return { repos: [] };
	const result = await apiPost<{ output?: { items?: unknown; cursor?: unknown }; data?: Enriched }>(
		'org.tangled.query.enrichResponse',
		{
			xrpc: 'org.tangled.repo.listRepos',
			params: { subject: did, limit: params.limit ?? 50, cursor: params.cursor },
			enrich: enrich(['items[].uri', 'items[].value.source.did'])
		},
		options
	);
	const repos = list(result?.output?.items)
		.map((item) => repoFromRecord(item, result?.data, handleOf(actor)))
		.filter((repo): repo is TangledRepo => !!repo);
	const cursor = text(result?.output?.cursor);
	return { repos, ...(cursor ? { cursor } : {}) };
}

const refOf = (repo: TangledRepo): TangledRepoRef => ({
	did: repo.did,
	name: repo.name,
	owner: repo.owner,
	url: repo.url
});

function stateOf(value: unknown, kind: 'issue' | 'pull'): TangledIssueState {
	if (value === 'completed' || value === 'merged') return kind === 'pull' ? 'merged' : 'completed';
	return value === 'closed' ? 'closed' : 'open';
}

/**
 * An issue or pull request by its number (they share one sequence): title, state, author,
 * repository and comment count. Null when there is none.
 */
export async function getIssue(
	owner: string,
	name: string,
	number: number,
	options: TangledReadOptions = {}
): Promise<TangledIssue | null> {
	if (!Number.isSafeInteger(number) || number < 1) return null;
	const repo = await getRepo(owner, name, options);
	if (!repo) return null;
	const uri = `at://${repo.did}/${TICKET}/${number}`;
	const [view, comments] = await Promise.all([
		api<Json>('org.tangled.track.getTicketView', { uri }, options),
		api<{ count?: unknown }>('org.tangled.feed.countComments', { subject: uri }, options).catch(
			() => null
		)
	]);
	const title = text(object(view?.title).text);
	const author = actorOf(view?.author);
	if (!view || !title || !author) return null;
	const kind = text(view.targetBranch) ? 'pull' : 'issue';
	return {
		uri,
		number,
		kind,
		title,
		...(text(object(view.body).text) ? { body: text(object(view.body).text) } : {}),
		state: stateOf(view.state, kind),
		author,
		repo,
		...(count(comments?.count) !== undefined ? { comments: count(comments?.count) } : {}),
		...(text(view.targetBranch) ? { targetBranch: text(view.targetBranch) } : {}),
		...(text(view.createdAt) ? { createdAt: text(view.createdAt) } : {}),
		url: tangledUrl({ kind, owner: ownerSegment(repo.owner), repo: repo.name, number })
	};
}

/** A commit by its hash (or a prefix of at least seven characters), read from the knot. */
export async function getCommit(
	owner: string,
	name: string,
	sha: string,
	options: TangledReadOptions = {}
): Promise<TangledCommit | null> {
	if (!/^[0-9a-f]{7,64}$/i.test(sha)) return null;
	const repo = await getRepo(owner, name, options);
	const knot = knotOrigin(repo?.knot);
	if (!repo || !knot) return null;
	const body = await getJson<{ commits?: unknown }>(
		withParams(`${knot}/xrpc/org.tangled.git.listCommits`, { repo: repo.did, ref: sha, limit: 1 }),
		options,
		{ external: true }
	);
	const commit = object(list(body?.commits)[0]);
	const hash = text(commit.hash);
	const message = typeof commit.message === 'string' ? commit.message : '';
	if (!hash || !hash.toLowerCase().startsWith(sha.toLowerCase())) return null;
	const author = object(commit.author);
	const email = text(author.email);
	return {
		sha: hash,
		message,
		subject: message.split('\n', 1)[0].trim(),
		author: {
			name: text(author.name) ?? email ?? 'Unknown',
			...(email && isDid(email) ? { did: email } : {})
		},
		...(text(author.when) ? { date: text(author.when) } : {}),
		repo: refOf(repo),
		url: tangledUrl({ kind: 'commit', owner: ownerSegment(repo.owner), repo: repo.name, sha: hash })
	};
}

/** At most this many lines of a file are read into `TangledFile.text`. */
export const MAX_FILE_LINES = 400;

/**
 * Lines of a file at a ref (branch, tag or commit), read from the knot: the given ones, or
 * the start of the file. Null for missing, binary and very large (over 1 MB) files.
 */
export async function getFile(
	owner: string,
	name: string,
	ref: string,
	path: string,
	lines?: TangledLines,
	options: TangledReadOptions = {}
): Promise<TangledFile | null> {
	const repo = await getRepo(owner, name, options);
	const knot = knotOrigin(repo?.knot);
	if (!repo || !knot || !path) return null;
	const content = await getText(
		withParams(`${knot}/xrpc/org.tangled.git.getBlob`, { repo: repo.did, ref, path }),
		options
	);
	if (content === null) return null;
	const all = content.split(/\r?\n/);
	if (all.length > 1 && all.at(-1) === '') all.pop();
	const start = lines?.start ?? 1;
	if (start > all.length) return null;
	const end = Math.min(lines?.end ?? all.length, all.length, start + MAX_FILE_LINES - 1);
	return {
		repo: refOf(repo),
		ref,
		path,
		text: all.slice(start - 1, end).join('\n'),
		start,
		end,
		lines: all.length,
		url: tangledUrl({
			kind: 'file',
			owner: ownerSegment(repo.owner),
			repo: repo.name,
			ref,
			path,
			...(lines ? { lines } : {})
		})
	};
}

type SnippetRecord = {
	name: string;
	description?: string;
	createdAt?: string;
	/** The text: inline in the older form. */
	text?: string;
	/** The CID of the text's blob, in the current form. */
	blob?: string;
};

function readSnippet(value: unknown): SnippetRecord | null {
	const record = object(value);
	const meta = {
		...(text(record.description) ? { description: text(record.description) } : {}),
		...(text(record.createdAt) ? { createdAt: text(record.createdAt) } : {})
	};
	if (record.$type === SNIPPET_COLLECTION) {
		const file = object(record.snippet);
		const cid = object(object(file.content).ref).$link;
		return typeof cid === 'string' && isCid(cid)
			? { name: text(file.name) ?? 'snippet', blob: cid, ...meta }
			: null;
	}
	if (record.$type === OLD_SNIPPET_COLLECTION && typeof record.contents === 'string')
		return { name: text(record.filename) ?? 'snippet', text: record.contents, ...meta };
	return null;
}

/**
 * A snippet ("string") by its author (handle or DID) and record key, in either form: the
 * current `org.tangled.snippet.string`, whose text is a blob on the author's PDS, or the older
 * `sh.tangled.string` with the text inline. The current form wins when both exist.
 */
export async function getSnippet(
	actor: string,
	rkey: string,
	options: TangledReadOptions = {}
): Promise<TangledSnippet | null> {
	if (!isRecordKey(rkey)) return null;
	const did = await resolveDid(actor, options);
	if (!did) return null;
	const [listed, pds] = await Promise.all([
		// Without the API, the PDS still has the record.
		api<{ value?: unknown }>(
			'org.tangled.string.getString',
			{ uri: `at://${did}/${SNIPPET_COLLECTION}/${rkey}` },
			options
		).catch(() => null),
		pdsOf(did, options)
	]);
	if (!pds) return null;
	const record = async (collection: string) =>
		readSnippet(
			(
				await getJson<{ value?: unknown }>(
					withParams(`${pds}/xrpc/com.atproto.repo.getRecord`, { repo: did, collection, rkey }),
					options,
					{ external: true }
				)
			)?.value
		);
	const handle = handleOf(actor);
	const author: TangledActor = { did, ...(handle ? { handle } : {}) };
	const snippet = (
		found: SnippetRecord,
		content: string,
		collection: TangledSnippet['collection']
	): TangledSnippet => ({
		uri: `at://${did}/${collection}/${rkey}`,
		author,
		name: found.name,
		...(found.description ? { description: found.description } : {}),
		text: content,
		...(found.createdAt ? { createdAt: found.createdAt } : {}),
		collection,
		url: tangledUrl({ kind: 'snippet', actor: handle ?? did, rkey })
	});

	// Tangled's API shows older snippets in the current form too, but their text is still in
	// the older record: that blob is not on the PDS.
	const current = listed ? readSnippet(listed.value) : await record(SNIPPET_COLLECTION);
	if (current?.blob) {
		const content = await getText(
			withParams(`${pds}/xrpc/com.atproto.sync.getBlob`, { did, cid: current.blob }),
			options
		);
		if (content !== null) return snippet(current, content, SNIPPET_COLLECTION);
	}
	const older = await record(OLD_SNIPPET_COLLECTION);
	return older?.text !== undefined ? snippet(older, older.text, OLD_SNIPPET_COLLECTION) : null;
}

function repoRef(value: unknown): TangledRepoRef | null {
	const ref = object(value);
	const name = text(ref.name);
	const ownerDid = text(ref.ownerDid);
	if (!name || !ownerDid || !isDid(ownerDid)) return null;
	const handle = text(ref.ownerHandle);
	const owner: TangledActor = {
		did: ownerDid,
		...(handle && handle !== 'handle.invalid' ? { handle } : {})
	};
	const did = text(ref.did) ?? uriDid(ref.uri);
	return { ...(did && isDid(did) ? { did } : {}), name, owner, url: repoUrl(owner, name) };
}

function activityItem(value: unknown, kind: 'issue' | 'pull'): TangledActivityItem | null {
	const item = object(value);
	const repo = repoRef(item.repo);
	const uri = text(item.uri);
	const number = Number(uriRkey(uri));
	const title = text(item.title);
	if (!repo || !uri || !title || !Number.isSafeInteger(number) || number < 1) return null;
	return {
		uri,
		number,
		title,
		state: stateOf(item.state, kind),
		comments: count(item.commentCount) ?? 0,
		createdAt: text(item.createdAt) ?? '',
		repo,
		url: tangledUrl({ kind, owner: ownerSegment(repo.owner), repo: repo.name, number })
	};
}

const present = <T>(value: T | null): value is T => value !== null;

function activityMonth(value: unknown): TangledActivityMonth | null {
	const month = object(value);
	const start = text(month.start);
	if (!start) return null;
	const commitRepos = list(month.commitRepos)
		.map((entry) => {
			const repo = repoRef(object(entry).repo);
			if (!repo) return null;
			const recent = list(object(entry).recent)
				.map((commit) => ({ sha: text(object(commit).sha), subject: text(object(commit).subject) }))
				.filter((commit): commit is { sha: string; subject: string } => !!commit.sha);
			return { repo, commits: count(object(entry).commits) ?? 0, recent };
		})
		.filter(present)
		.sort((a, b) => b.commits - a.commits);
	const repos = list(month.repos)
		.map((entry): TangledActivityMonth['repos'][number] | null => {
			const repo = repoRef(object(entry).repo);
			const kind = object(entry).kind;
			const description = text(object(entry).description);
			return repo && (kind === 'created' || kind === 'forked')
				? { repo, kind, ...(description ? { description } : {}) }
				: null;
		})
		.filter(present);
	return {
		start,
		commits: count(month.commits) ?? 0,
		commitRepoCount: count(month.commitRepoCount) ?? commitRepos.length,
		commitRepos,
		repos,
		issues: list(month.issues)
			.map((item) => activityItem(item, 'issue'))
			.filter(present),
		pulls: list(month.pulls)
			.map((item) => activityItem(item, 'pull'))
			.filter(present)
	};
}

/**
 * An account's activity by calendar month (UTC), newest first: commits and the busiest
 * repositories, repositories created or forked, issues and pull requests opened.
 */
export async function getActivity(
	actor: string,
	params: { months?: number } = {},
	options: TangledReadOptions = {}
): Promise<TangledActivity> {
	const did = await resolveDid(actor, options);
	if (!did) return { months: [], truncated: false };
	const months = Math.min(12, Math.max(1, Math.round(params.months ?? 7)));
	const body = await api<{ months?: unknown; truncated?: unknown }>(
		'org.tangled.actor.getProfileActivity',
		{ actor: did, months },
		options
	);
	return {
		months: list(body?.months).map(activityMonth).filter(present),
		truncated: body?.truncated === true
	};
}

/** The URI of `viewer`'s star on a repository (by its DID), or null when they gave none. */
export async function getStar(
	viewer: string,
	repo: string,
	options: TangledReadOptions = {}
): Promise<string | null> {
	if (!isDid(viewer) || !isDid(repo)) return null;
	const body = await api<{ uri?: unknown }>(
		'org.tangled.feed.getStar',
		{ actor: viewer, subject: repo },
		options
	);
	const uri = text(body?.uri);
	return uri && uriDid(uri) === viewer ? uri : null;
}

/** What each kind of link shows. */
export type TangledLinkData = {
	repo: TangledRepo;
	issue: TangledIssue;
	pull: TangledIssue;
	commit: TangledCommit;
	file: TangledFile;
	snippet: TangledSnippet;
};

/** What a link from `parseTangledLink` shows; null when there is nothing to show. */
export function readTangledLink<K extends TangledLink['kind']>(
	link: Extract<TangledLink, { kind: K }>,
	options: TangledReadOptions = {}
): Promise<TangledLinkData[K] | null> {
	const read = link as TangledLink;
	type Result = Promise<TangledLinkData[K] | null>;
	switch (read.kind) {
		case 'repo':
			return getRepo(read.owner, read.repo, options) as Result;
		case 'issue':
		case 'pull':
			return getIssue(read.owner, read.repo, read.number, options) as Result;
		case 'commit':
			return getCommit(read.owner, read.repo, read.sha, options) as Result;
		case 'file':
			return getFile(read.owner, read.repo, read.ref, read.path, read.lines, options) as Result;
		case 'snippet':
			return getSnippet(read.actor, read.rkey, options) as Result;
	}
}
