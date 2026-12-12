import { isCid, isDid, isRecordKey } from '@atcute/lexicons/syntax';
import { blueskyAvatarUrl } from '../social/avatar.js';
import { cdnUrl } from '../events/atproto-helpers.js';
import { hasModerationLabel } from '../social/posts.js';
import { safeHttpUrl } from '../urls.js';
import {
	TangledError,
	api,
	apiPost,
	apiText,
	appview,
	didOf,
	hostJson,
	hostText,
	knotOrigin,
	pdsOfDid,
	remember,
	withTimeout
} from './http.js';
import { tangledUrl, type TangledLines, type TangledLink } from './links.js';
import type {
	TangledActivityItem,
	TangledActivityMonth,
	TangledActivityResult,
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

/** At most this many lines of a file or snippet are read into its `text`. */
export const MAX_CODE_LINES = 400;
/** At most this many bytes (UTF-8) of a file or snippet are read into its `text`. */
export const MAX_CODE_BYTES = 64 * 1024;
/** Longer lines are cut, and end in `…`. */
const MAX_LINE_LENGTH = 1000;

/** The read's own options, with the signal that ends it. */
type Read = TangledReadOptions & { signal: AbortSignal };
/** Runs a read within its time limit (`options.timeout`), ended by `options.signal` too. */
const timed = <T>(options: TangledReadOptions, read: (options: Read) => Promise<T>) =>
	withTimeout(options, (signal) => read({ ...options, signal }));

// ---------------------------------------------------------------------------------------------
// Moderation
// ---------------------------------------------------------------------------------------------

/**
 * The accounts among `dids` that may be shown: those the AppView (`configureAtproto`) knows and
 * gives no moderation label. It leaves out taken-down accounts, so they are not shown either.
 * Throws when the AppView could not say: moderation fails closed.
 */
async function shown(dids: readonly string[], options: Read): Promise<Set<string>> {
	const actors: string[] = [...new Set(dids)].filter((did) => isDid(did));
	const pages: string[][] = [];
	for (let index = 0; index < actors.length; index += 25)
		pages.push(actors.slice(index, index + 25));
	const answers = await Promise.all(
		pages.map((page) =>
			remember(options, `profiles:${page.join(' ')}`, async (current) => {
				const body = await appview<{ profiles?: unknown }>(
					'app.bsky.actor.getProfiles',
					{ actors: page },
					current,
					{ strict: true }
				);
				if (!Array.isArray(body?.profiles)) throw new TangledError(502, 'No profiles');
				return body.profiles as unknown[];
			})
		)
	);
	const visible = new Set<string>();
	for (const profile of answers.flat()) {
		const { did, labels } = object(profile);
		if (typeof did === 'string' && actors.includes(did) && !hasModerationLabel({ labels }))
			visible.add(did);
	}
	return visible;
}

/**
 * A repository as shown: null when its owner may not be shown; without the name of a fork's
 * source when that owner may not.
 */
function moderated(repo: TangledRepo, visible: Set<string>): TangledRepo | null {
	if (!visible.has(repo.owner.did)) return null;
	const source = repo.source;
	return source?.kind === 'tangled' && source.owner && !visible.has(source.owner.did)
		? { ...repo, source: { kind: 'tangled', did: source.did } }
		: repo;
}

/** The accounts a repository card shows. */
const accountsOf = (repo: TangledRepo) => [
	repo.owner.did,
	...(repo.source?.kind === 'tangled' && repo.source.owner ? [repo.source.owner.did] : [])
];

// ---------------------------------------------------------------------------------------------
// Repositories
// ---------------------------------------------------------------------------------------------

/** An avatar on the image CDN, from the blob's CID in the account's profile. */
function avatarOf(did: string, actor: Json): string | undefined {
	const cid = actor.avatarCid;
	return typeof cid === 'string' && isCid(cid) && /^[a-z0-9]+$/i.test(cid)
		? blueskyAvatarUrl(`${cdnUrl()}/img/avatar_thumbnail/plain/${did}/${cid}@jpeg`)
		: undefined;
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
/** The handle a reader was given, which resolved to the DID it read with. */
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

/**
 * A repository record (`org.tangled.repo.manifest`), with what `enrichResponse` added. `named`
 * is the account the reader asked about, by the DID its handle resolved to: that handle is
 * used for the owner only when the record names the same DID.
 */
function repoFromRecord(
	item: unknown,
	data: unknown,
	named: { did: string; handle?: string }
): TangledRepo | null {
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
	const handle = ownerDid === named.did ? named.handle : undefined;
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
	if (!text(source.uri)) return undefined;
	const url = safeHttpUrl(source.uri);
	return url ? { kind: 'external', url } : { kind: 'external' };
}

const enrich = (targets: string[]) => [{ source: SOURCE, type: VIEW, targets }];

/** A repository by owner and name, without moderation. The other readers start here too. */
async function readRepo(owner: string, name: string, options: Read): Promise<TangledRepo | null> {
	const did = await didOf(owner, options);
	if (!did) return null;
	return remember(options, `repo:${did}/${name}`, async (current) => {
		const result = await apiPost<{ output?: unknown; data?: Enriched }>(
			'org.tangled.query.enrichResponse',
			{
				xrpc: 'org.tangled.repo.getRepoByName',
				params: { owner: did, name },
				enrich: enrich(['uri', 'value.source.did'])
			},
			current
		);
		const repo =
			result && repoFromRecord(result.output, result.data, { did, handle: handleOf(owner) });
		// The record must be the named account's.
		return repo?.owner.did === did ? repo : null;
	});
}

/**
 * A repository by owner (handle or DID) and name, with its stars, language, forks and open
 * issues and pull requests where Tangled has them. Null when there is no such repository, or
 * when the AppView hides its owner.
 */
export function getRepo(
	owner: string,
	name: string,
	options: TangledReadOptions = {}
): Promise<TangledRepo | null> {
	return timed(options, async (read) => {
		const repo = await readRepo(owner, name, read);
		return repo && moderated(repo, await shown(accountsOf(repo), read));
	});
}

/**
 * An account's public repositories, newest first, with the same details as `getRepo`. A page
 * can be shorter than `limit`, as private repositories are left out: read on while there is a
 * `cursor`. Empty when the AppView hides the account.
 */
export function getRepos(
	actor: string,
	params: { limit?: number; cursor?: string } = {},
	options: TangledReadOptions = {}
): Promise<{ repos: TangledRepo[]; cursor?: string }> {
	return timed(options, async (read) => {
		const did = await didOf(actor, read);
		if (!did) return { repos: [] };
		const result = await apiPost<{
			output?: { items?: unknown; cursor?: unknown };
			data?: Enriched;
		}>(
			'org.tangled.query.enrichResponse',
			{
				xrpc: 'org.tangled.repo.listRepos',
				params: { subject: did, limit: params.limit ?? 50, cursor: params.cursor },
				enrich: enrich(['items[].uri', 'items[].value.source.did'])
			},
			read
		);
		const found = new Map<string, TangledRepo>();
		for (const item of list(result?.output?.items)) {
			const repo = repoFromRecord(item, result?.data, { did, handle: handleOf(actor) });
			if (repo && !found.has(repo.did)) found.set(repo.did, repo);
		}
		const visible = await shown([did, ...[...found.values()].flatMap(accountsOf)], read);
		if (!visible.has(did)) return { repos: [] };
		const repos = [...found.values()]
			.map((repo) => moderated(repo, visible))
			.filter((repo): repo is TangledRepo => !!repo);
		const cursor = text(result?.output?.cursor);
		return { repos, ...(cursor ? { cursor } : {}) };
	});
}

const refOf = (repo: TangledRepo): TangledRepoRef => ({
	did: repo.did,
	name: repo.name,
	owner: repo.owner,
	url: repo.url
});

function stateOf(value: unknown, kind: 'issue' | 'pull'): TangledIssueState {
	if (value === 'open') return 'open';
	if (value === 'completed' || value === 'merged') return kind === 'pull' ? 'merged' : 'completed';
	return value === 'closed' ? 'closed' : 'unknown';
}

/**
 * An issue or pull request by its number (they share one sequence): title, state, author,
 * repository and comment count. Null when there is none, or when the AppView hides its author
 * or the repository's owner.
 */
export function getIssue(
	owner: string,
	name: string,
	number: number,
	options: TangledReadOptions = {}
): Promise<TangledIssue | null> {
	return timed(options, async (read) => {
		if (!Number.isSafeInteger(number) || number < 1) return null;
		const found = await readRepo(owner, name, read);
		if (!found) return null;
		const uri = `at://${found.did}/${TICKET}/${number}`;
		const [view, comments] = await Promise.all([
			api<Json>('org.tangled.track.getTicketView', { uri }, read),
			api<{ count?: unknown }>('org.tangled.feed.countComments', { subject: uri }, read).catch(
				() => null
			)
		]);
		const title = text(object(view?.title).text);
		const author = actorOf(view?.author);
		if (!view || !title || !author) return null;
		const visible = await shown([...accountsOf(found), author.did], read);
		const repo = moderated(found, visible);
		if (!repo || !visible.has(author.did)) return null;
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
	});
}

const FULL_HASH = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i;

/**
 * A commit by its hash, or a prefix of at least seven characters. A full hash is read through
 * Tangled's API; a prefix only the repository's knot can find (see `hosts`). Null when there
 * is none, or when the AppView hides the repository's owner.
 */
export function getCommit(
	owner: string,
	name: string,
	sha: string,
	options: TangledReadOptions = {}
): Promise<TangledCommit | null> {
	return timed(options, async (read) => {
		if (!/^[0-9a-f]{7,64}$/i.test(sha)) return null;
		const repo = await readRepo(owner, name, read);
		if (!repo) return null;
		const visible = (accounts: Set<string>) => accounts.has(repo.owner.did);
		let body: { commits?: unknown } | null;
		if (FULL_HASH.test(sha)) {
			const [answer, accounts] = await Promise.all([
				// `temp`: Tangled may still change this.
				api<{ commits?: unknown }>(
					'org.tangled.temp.git.listCommits',
					{ repos: [repo.did], ranges: [sha.toLowerCase()], limit: 1 },
					read
				),
				shown([repo.owner.did], read)
			]);
			if (!visible(accounts)) return null;
			body = answer;
		} else {
			const knot = knotOrigin(repo.knot);
			// No knot before the AppView has had its say.
			if (!knot || !visible(await shown([repo.owner.did], read))) return null;
			body = await hostJson<{ commits?: unknown }>(
				knot,
				'/xrpc/org.tangled.git.listCommits',
				{ repo: repo.did, ref: sha, limit: 1 },
				read
			);
		}
		const commit = object(list(body?.commits)[0]);
		const hash = text(commit.hash) ?? text(commit.oid);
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
			url: tangledUrl({
				kind: 'commit',
				owner: ownerSegment(repo.owner),
				repo: repo.name,
				sha: hash
			})
		};
	});
}

/**
 * Lines `start` to `end` (from 1, both included) of `all`, within `MAX_CODE_LINES`,
 * `MAX_CODE_BYTES` and the longest line. `truncated` when any of it was left out.
 */
function excerpt(all: readonly string[], start: number, end: number) {
	const wanted = Math.min(end, all.length);
	const last = Math.min(wanted, start + MAX_CODE_LINES - 1);
	const encoder = new TextEncoder();
	const lines: string[] = [];
	let bytes = 0;
	let truncated = last < wanted;
	for (let number = start; number <= last; number++) {
		let line = all[number - 1];
		if (line.length > MAX_LINE_LENGTH) {
			// Not between the halves of a surrogate pair.
			const cut = /[\uD800-\uDBFF]/.test(line[MAX_LINE_LENGTH - 1])
				? MAX_LINE_LENGTH - 1
				: MAX_LINE_LENGTH;
			line = `${line.slice(0, cut)}…`;
			truncated = true;
		}
		const size = encoder.encode(line).byteLength + 1;
		if (bytes + size > MAX_CODE_BYTES && lines.length) {
			truncated = true;
			break;
		}
		bytes += size;
		lines.push(line);
	}
	return { text: lines.join('\n'), end: start + lines.length - 1, truncated };
}

/** The lines of a text, without the empty one after a final newline. */
function linesOf(content: string): string[] {
	const all = content.split(/\r?\n/);
	if (all.length > 1 && all.at(-1) === '') all.pop();
	return all;
}

/**
 * Lines of a file at a ref (branch, tag or commit), read through Tangled's API: the given
 * ones, or the start of the file, at most `MAX_CODE_LINES` and `MAX_CODE_BYTES`. Null for
 * missing, binary and very large (over 1 MB) files, and when the AppView hides the
 * repository's owner.
 */
export function getFile(
	owner: string,
	name: string,
	ref: string,
	path: string,
	lines?: TangledLines,
	options: TangledReadOptions = {}
): Promise<TangledFile | null> {
	return timed(options, async (read) => {
		const repo = await readRepo(owner, name, read);
		if (!repo || !path || !ref) return null;
		const [content, visible] = await Promise.all([
			// `temp`: Tangled may still change this. Its own "raw" links lead here.
			apiText('org.tangled.temp.git.getBlob', { repo: repo.did, ref, path }, read),
			shown([repo.owner.did], read)
		]);
		if (content === null || !visible.has(repo.owner.did)) return null;
		const all = linesOf(content);
		const start = lines?.start ?? 1;
		if (start > all.length) return null;
		const cut = excerpt(all, start, lines?.end ?? all.length);
		return {
			repo: refOf(repo),
			ref,
			path,
			text: cut.text,
			start,
			end: cut.end,
			lines: all.length,
			truncated: cut.truncated,
			url: tangledUrl({
				kind: 'file',
				owner: ownerSegment(repo.owner),
				repo: repo.name,
				ref,
				path,
				...(lines ? { lines } : {})
			})
		};
	});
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
 * `sh.tangled.string` with the text inline.
 *
 * Only snippets Tangled's API lists are shown, so whatever Tangled takes down is not; it lists
 * older ones in the current form too. Nothing else is contacted before it has. The text comes
 * from the author's PDS, which `hosts` must allow. At most `MAX_CODE_LINES` and
 * `MAX_CODE_BYTES`. Null when there is none, or when the AppView hides the author.
 */
export function getSnippet(
	actor: string,
	rkey: string,
	options: TangledReadOptions = {}
): Promise<TangledSnippet | null> {
	return timed(options, async (read) => {
		if (!isRecordKey(rkey)) return null;
		const did = await didOf(actor, read);
		if (!did) return null;
		const [listed, visible] = await Promise.all([
			api<{ value?: unknown }>(
				'org.tangled.string.getString',
				{ uri: `at://${did}/${SNIPPET_COLLECTION}/${rkey}` },
				read
			),
			shown([did], read)
		]);
		const current = listed && readSnippet(listed.value);
		if (!current || !visible.has(did)) return null;

		const handle = handleOf(actor);
		const author: TangledActor = { did, ...(handle ? { handle } : {}) };
		const snippet = (
			found: SnippetRecord,
			content: string,
			collection: TangledSnippet['collection']
		): TangledSnippet => {
			const all = linesOf(content);
			const cut = excerpt(all, 1, all.length);
			return {
				uri: `at://${did}/${collection}/${rkey}`,
				author,
				name: found.name,
				...(found.description ? { description: found.description } : {}),
				text: cut.text,
				lines: all.length,
				truncated: cut.truncated,
				...(found.createdAt ? { createdAt: found.createdAt } : {}),
				collection,
				url: tangledUrl({ kind: 'snippet', actor: handle ?? did, rkey })
			};
		};
		if (current.text !== undefined) return snippet(current, current.text, OLD_SNIPPET_COLLECTION);

		const pds = await pdsOfDid(did, read);
		if (!pds) return null;
		const content = await hostText(
			pds,
			'/xrpc/com.atproto.sync.getBlob',
			{ did, cid: current.blob },
			read
		);
		if (content !== null) return snippet(current, content, SNIPPET_COLLECTION);
		// Tangled's API shows older snippets in the current form, but their text is still in the
		// older record: that blob is not on the PDS.
		const older = readSnippet(
			(
				await hostJson<{ value?: unknown }>(
					pds,
					'/xrpc/com.atproto.repo.getRecord',
					{ repo: did, collection: OLD_SNIPPET_COLLECTION, rkey },
					read
				)
			)?.value
		);
		return older?.text !== undefined ? snippet(older, older.text, OLD_SNIPPET_COLLECTION) : null;
	});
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
 * repositories, repositories created or forked, issues and pull requests opened. Empty when
 * the AppView hides the account.
 */
export function getActivity(
	actor: string,
	params: { months?: number } = {},
	options: TangledReadOptions = {}
): Promise<TangledActivityResult> {
	return timed(options, async (read) => {
		const none = { months: [], truncated: false };
		const did = await didOf(actor, read);
		if (!did) return none;
		const months = Math.min(12, Math.max(1, Math.round(params.months ?? 7)));
		const [body, visible] = await Promise.all([
			api<{ months?: unknown; truncated?: unknown }>(
				'org.tangled.actor.getProfileActivity',
				{ actor: did, months },
				read
			),
			shown([did], read)
		]);
		if (!visible.has(did)) return none;
		return {
			months: list(body?.months).map(activityMonth).filter(present),
			truncated: body?.truncated === true
		};
	});
}

/** The URI of `viewer`'s star on a repository (by its DID), or null when they gave none. */
export function getStar(
	viewer: string,
	repo: string,
	options: TangledReadOptions = {}
): Promise<string | null> {
	return timed(options, async (read) => {
		if (!isDid(viewer) || !isDid(repo)) return null;
		const body = await api<{ uri?: unknown }>(
			'org.tangled.feed.getStar',
			{ actor: viewer, subject: repo },
			read
		);
		const uri = text(body?.uri);
		return uri && uriDid(uri) === viewer ? uri : null;
	});
}

/** The DID of an account named by handle or DID, or null when the handle names nobody. */
export function resolveDid(
	actor: string,
	options: TangledReadOptions = {}
): Promise<string | null> {
	return timed(options, (read) => didOf(actor, read));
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
