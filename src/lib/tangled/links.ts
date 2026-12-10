import { isDid, isHandle, isRecordKey } from '@atcute/lexicons/syntax';

export const TANGLED_ORIGIN = 'https://tangled.org';

/** Lines of a file, both included, from 1. */
export type TangledLines = { start: number; end: number };

/**
 * A link to something on Tangled. `owner` and `actor` are a handle (lowercase) or a DID, as
 * written in the link. Issues and pull requests share one number sequence, so `issue` and
 * `pull` only say which page the link opens.
 */
export type TangledLink =
	| { kind: 'repo'; owner: string; repo: string; url: string }
	| { kind: 'issue' | 'pull'; owner: string; repo: string; number: number; url: string }
	| { kind: 'commit'; owner: string; repo: string; sha: string; url: string }
	| {
			kind: 'file';
			owner: string;
			repo: string;
			ref: string;
			path: string;
			lines?: TangledLines;
			url: string;
	  }
	| { kind: 'snippet'; actor: string; rkey: string; url: string };

type WithoutUrl<T> = T extends unknown ? Omit<T, 'url'> : never;
export type TangledLinkTarget = WithoutUrl<TangledLink>;

const HOSTS = new Set(['tangled.org', 'www.tangled.org', 'tangled.sh', 'www.tangled.sh']);
const NUMBER = /^[1-9]\d{0,9}$/;
const SHA = /^[0-9a-f]{7,64}$/i;
const LINES = /^#L(\d+)(?:-L?(\d+))?$/;

/** A handle or DID as written in a link (`@` allowed), or null. */
export function tangledActor(value: string): string | null {
	const actor = value.startsWith('@') ? value.slice(1) : value;
	if (isDid(actor)) return actor;
	return isHandle(actor) ? actor.toLowerCase() : null;
}

const isRepoName = (value: string) => isRecordKey(value) && value !== '.' && value !== '..';

/** `#L10`, `#L10-20` or `#L10-L20`, as Tangled writes and reads them. */
export function parseTangledLines(hash: string): TangledLines | undefined {
	const match = LINES.exec(hash);
	if (!match) return undefined;
	const a = Number(match[1]);
	const b = match[2] === undefined ? a : Number(match[2]);
	if (a < 1 || b < 1 || !Number.isSafeInteger(a) || !Number.isSafeInteger(b)) return undefined;
	return { start: Math.min(a, b), end: Math.max(a, b) };
}

function segments(pathname: string): string[] | null {
	try {
		return pathname
			.split('/')
			.filter(Boolean)
			.map((part) => decodeURIComponent(part));
	} catch {
		return null;
	}
}

/**
 * Reads a Tangled link (tangled.org, or the older tangled.sh): a repository, an issue, a pull
 * request, a commit, lines of a file, or a snippet. Syntax only; nothing is fetched.
 */
export function parseTangledLink(input: string | URL): TangledLink | null {
	let url: URL;
	try {
		url = new URL(input);
	} catch {
		return null;
	}
	if (
		(url.protocol !== 'https:' && url.protocol !== 'http:') ||
		!HOSTS.has(url.hostname.toLowerCase()) ||
		url.port ||
		url.username ||
		url.password
	)
		return null;
	const parts = segments(url.pathname);
	if (!parts || parts.length < 2) return null;
	const href = url.href;

	if (parts[0] === 'strings') {
		const actor = tangledActor(parts[1]);
		return parts.length === 3 && actor && isRecordKey(parts[2])
			? { kind: 'snippet', actor, rkey: parts[2], url: href }
			: null;
	}
	const owner = tangledActor(parts[0]);
	const repo = parts[1];
	if (!owner || !isRepoName(repo)) return null;
	if (parts.length === 2) return { kind: 'repo', owner, repo, url: href };

	const [, , section, id] = parts;
	if (section === 'issues' && parts.length === 4 && NUMBER.test(id))
		return { kind: 'issue', owner, repo, number: Number(id), url: href };
	// `/pulls/<n>/<round>/<range>` show a round of the same pull request.
	if (section === 'pulls' && parts.length <= 6 && NUMBER.test(id ?? ''))
		return { kind: 'pull', owner, repo, number: Number(id), url: href };
	if (section === 'commit' && parts.length === 4 && SHA.test(id))
		return { kind: 'commit', owner, repo, sha: id.toLowerCase(), url: href };
	if (section === 'blob' && parts.length >= 5) {
		const lines = parseTangledLines(url.hash);
		return {
			kind: 'file',
			owner,
			repo,
			ref: id,
			path: parts.slice(4).join('/'),
			...(lines ? { lines } : {}),
			url: href
		};
	}
	return null;
}

// DIDs keep their colons, as Tangled writes them.
const encode = (value: string) =>
	encodeURIComponent(value).replace(/%3A/gi, ':').replace(/%40/g, '@');

/** The page on tangled.org for a link target: `tangledUrl({ kind: 'repo', owner, repo })`. */
export function tangledUrl(target: TangledLinkTarget): string {
	if (target.kind === 'snippet')
		return `${TANGLED_ORIGIN}/strings/${encode(target.actor)}/${encode(target.rkey)}`;
	const base = `${TANGLED_ORIGIN}/${encode(target.owner)}/${encode(target.repo)}`;
	switch (target.kind) {
		case 'repo':
			return base;
		case 'issue':
			return `${base}/issues/${target.number}`;
		case 'pull':
			return `${base}/pulls/${target.number}`;
		case 'commit':
			return `${base}/commit/${encode(target.sha)}`;
		case 'file': {
			const path = target.path.split('/').map(encode).join('/');
			const lines = target.lines
				? `#L${target.lines.start}${target.lines.end === target.lines.start ? '' : `-${target.lines.end}`}`
				: '';
			return `${base}/blob/${encode(target.ref)}/${path}${lines}`;
		}
	}
}
