import { describe, expect, it, vi } from 'vitest';
import {
	MAX_CODE_BYTES,
	MAX_CODE_LINES,
	TangledError,
	TangledHostError,
	getActivity,
	getCommit,
	getFile,
	getIssue,
	getRepo,
	getRepos,
	getSnippet,
	getStar,
	isTangledHost,
	resolveDid,
	starRecord,
	starRepo,
	unstarRepo
} from '../lib/tangled-data.js';
import { recordedBody, recordedFetch } from '../playground/tangled/fixtures.js';

const OPPI = 'did:plc:qfpnj4og54vl56wngdriaxug';
const TANGLED = 'did:plc:wshs7t2adsemcrrd4snkeqli';
const CORE = 'did:plc:j5hmlfdrwkvtxm7cjmu7j2is';
const OLD = 'did:plc:bd3myefu7fliw2q3cgpxtps4';
const BOLTLESS = 'did:plc:xasnlahkri4ewmbuzly2rlc5';
const SHA = 'c974f8494a73125a23bb5da8fae9c54bd9649988';

const ENRICH = 'POST https://api.tangled.org/xrpc/org.tangled.query.enrichResponse';
const PROFILES = 'GET https://public.api.bsky.app/xrpc/app.bsky.actor.getProfiles';
const BLOB = 'GET https://api.tangled.org/xrpc/org.tangled.temp.git.getBlob';
const GET_STRING = 'GET https://api.tangled.org/xrpc/org.tangled.string.getString';
const hidden = (did: string) => ({
	labels: [{ src: 'did:plc:ar7c4by46qjdydhdevvrndac', uri: did, val: '!hide' }]
});
/** The recorded repository `tangled.org/core`, on another knot. */
function coreOn(knot: string) {
	const body = structuredClone(recordedBody('repo tangled.org/core')) as {
		output: { knot: string };
	};
	body.output.knot = knot;
	return { [ENRICH]: { status: 200, body } };
}
const hosts = (fetch: { calls: string[] }) => [
	...new Set(fetch.calls.map((call) => new URL(call.split(' ')[1]).host))
];

describe('repositories', () => {
	it('reads a repository with its stars, language, forks and open issues and pulls', async () => {
		const fetch = recordedFetch();
		const repo = await getRepo('tangled.org', 'core', { fetch });
		expect(repo).toMatchObject({
			did: CORE,
			name: 'core',
			owner: { did: TANGLED, handle: 'tangled.org' },
			url: 'https://tangled.org/tangled.org/core',
			description: 'Monorepo for Tangled',
			language: 'Rust',
			stars: 1715,
			forks: 264,
			issues: 329,
			pulls: 55,
			defaultBranch: 'master',
			knot: 'knot1.tangled.sh'
		});
		expect(repo?.owner.avatar).toMatch(
			/^https:\/\/cdn\.bsky\.app\/img\/avatar_thumbnail\/plain\/did:plc:wshs7t2adsemcrrd4snkeqli\/bafkrei\w+@jpeg$/
		);
		expect(repo?.source).toBeUndefined();
		// The handle, one request for the record and its counts, and the owner's profile.
		expect(fetch.calls.map((call) => call.split('?')[0])).toEqual([
			'GET https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle',
			ENRICH,
			PROFILES
		]);
	});

	it('reads a fork of a Tangled repository, which has no stars', async () => {
		const repo = await getRepo('oppi.li', 'jacquard-fork', { fetch: recordedFetch() });
		expect(repo).toMatchObject({ name: 'jacquard-fork', stars: 0, language: 'Rust' });
		expect(repo?.source).toEqual({
			kind: 'tangled',
			did: 'did:plc:wdwjpjdnpdenmzxodlngrn56',
			name: 'jacquard',
			owner: expect.objectContaining({ did: BOLTLESS, handle: 'boltless.me' }),
			url: 'https://tangled.org/boltless.me/jacquard'
		});
	});

	it('reads a fork of a repository elsewhere, by an HTTP(S) address only', async () => {
		const repo = await getRepo('oppi.li', 'chroma', { fetch: recordedFetch() });
		expect(repo?.source).toEqual({
			kind: 'external',
			url: 'https://github.com/oppiliappan/chroma.git'
		});
		const body = structuredClone(
			recordedBody('repo oppi.li/chroma (a fork of a GitHub repository)')
		);
		(body as { output: { value: { source: { uri: string } } } }).output.value.source.uri =
			'javascript:alert(1)';
		const fetch = recordedFetch({ [ENRICH]: { status: 200, body } });
		expect((await getRepo('oppi.li', 'chroma', { fetch }))?.source).toEqual({ kind: 'external' });
	});

	it('answers null for a repository that does not exist', async () => {
		const fetch = recordedFetch({
			[ENRICH]: { status: 404, body: { error: 'RecordNotFound', message: 'record not found' } }
		});
		await expect(getRepo('tangled.org', 'nope', { fetch })).resolves.toBeNull();
	});

	it('throws when Tangled fails, so an embed can try again later', async () => {
		const fetch = recordedFetch({
			[ENRICH]: { status: 502, body: { error: 'UpstreamFailure', message: 'try again' } }
		});
		const error = await getRepo('tangled.org', 'core', { fetch }).catch((error) => error);
		expect(error).toBeInstanceOf(TangledError);
		expect(error).toMatchObject({ status: 502, message: 'try again' });
	});

	it('uses the handle it was given only for the account it names', async () => {
		const body = structuredClone(recordedBody('repo tangled.org/core')) as {
			output: { value: { declaration: { owner: string } } };
			data: unknown;
		};
		body.output.value.declaration.owner = OPPI;
		body.data = {};
		// The record is someone else's: not the repository the link names.
		await expect(
			getRepo('tangled.org', 'core', { fetch: recordedFetch({ [ENRICH]: { status: 200, body } }) })
		).resolves.toBeNull();
	});

	it('shows avatars only from the image CDN', async () => {
		const body = structuredClone(recordedBody('repo tangled.org/core')) as {
			data: Record<string, Record<string, Record<string, { owner: Record<string, unknown> }>>>;
		};
		for (const view of Object.values(body.data).flatMap((entry) =>
			Object.values(entry).flatMap((by) => Object.values(by))
		)) {
			delete view.owner.avatarCid;
			view.owner.avatar = 'http://tracker.example.net/a.png';
		}
		const repo = await getRepo('tangled.org', 'core', {
			fetch: recordedFetch({ [ENRICH]: { status: 200, body } })
		});
		expect(repo?.owner).toEqual({ did: TANGLED, handle: 'tangled.org' });
	});

	it("lists an account's repositories with their counts and forks", async () => {
		const { repos } = await getRepos('oppi.li', { limit: 6 }, { fetch: recordedFetch() });
		expect(repos.map((repo) => repo.name)).toEqual([
			'clap-man',
			'haskell.tile',
			'sdk',
			'jacquard-fork',
			'chroma',
			'meridian'
		]);
		expect(repos.every((repo) => repo.owner.handle === 'oppi.li')).toBe(true);
		expect(repos.find((repo) => repo.name === 'jacquard-fork')?.source).toMatchObject({
			kind: 'tangled',
			name: 'jacquard'
		});
		expect(repos.every((repo) => typeof repo.stars === 'number')).toBe(true);
	});

	it('lists each repository once', async () => {
		const body = structuredClone(recordedBody('repos of oppi.li')) as {
			output: { items: unknown[] };
		};
		body.output.items.push(body.output.items[0]);
		const fetch = recordedFetch({ [ENRICH]: { status: 200, body } });
		const { repos } = await getRepos('oppi.li', { limit: 6 }, { fetch });
		expect(repos).toHaveLength(6);
	});
});

describe('moderation', () => {
	it('shows nothing of an owner the AppView labels', async () => {
		const fetch = recordedFetch({}, { profiles: { [TANGLED]: hidden(TANGLED) } });
		await expect(getRepo('tangled.org', 'core', { fetch })).resolves.toBeNull();
		await expect(getIssue('tangled.org', 'core', 4929, { fetch })).resolves.toBeNull();
		await expect(getCommit('tangled.org', 'core', 'c974f84', { fetch })).resolves.toBeNull();
		await expect(
			getFile('tangled.org', 'core', 'master', 'flake.nix', undefined, { fetch })
		).resolves.toBeNull();
		// Nothing was asked of the knot.
		expect(hosts(fetch)).not.toContain('knot1.tangled.sh');
	});

	it('shows nothing of an account the AppView does not know, e.g. one taken down', async () => {
		const fetch = recordedFetch({}, { profiles: { [BOLTLESS]: null } });
		// An issue by them.
		await expect(getIssue('tangled.org', 'core', 4929, { fetch })).resolves.toBeNull();
		await expect(getIssue('tangled.org', 'core', 4894, { fetch })).resolves.not.toBeNull();
		await expect(
			getRepos(
				'oppi.li',
				{ limit: 6 },
				{ fetch: recordedFetch({}, { profiles: { [OPPI]: null } }) }
			)
		).resolves.toEqual({ repos: [] });
		await expect(
			getActivity(
				'oppi.li',
				{ months: 3 },
				{ fetch: recordedFetch({}, { profiles: { [OPPI]: null } }) }
			)
		).resolves.toEqual({ months: [], truncated: false });
	});

	it('leaves out the name of a fork’s source whose owner may not be shown', async () => {
		const fetch = recordedFetch({}, { profiles: { [BOLTLESS]: hidden(BOLTLESS) } });
		const repo = await getRepo('oppi.li', 'jacquard-fork', { fetch });
		expect(repo?.source).toEqual({ kind: 'tangled', did: 'did:plc:wdwjpjdnpdenmzxodlngrn56' });
	});

	it('hides a snippet whose author is labeled', async () => {
		const fetch = recordedFetch({}, { profiles: { [OPPI]: hidden(OPPI) } });
		await expect(getSnippet('oppi.li', '3lvy2qbitmw22', { fetch })).resolves.toBeNull();
		// Not even their PDS was asked.
		expect(hosts(fetch)).not.toContain('grisette.us-west.host.bsky.network');
	});

	it('does not count labels an account gives itself that are not about moderation', async () => {
		const fetch = recordedFetch(
			{},
			{ profiles: { [TANGLED]: { labels: [{ src: TANGLED, uri: TANGLED, val: 'bot' }] } } }
		);
		await expect(getRepo('tangled.org', 'core', { fetch })).resolves.not.toBeNull();
	});

	it('throws when the AppView fails, so the link stays a link', async () => {
		const fetch = recordedFetch({ [PROFILES]: { status: 502, body: { error: 'Upstream' } } });
		await expect(getRepo('tangled.org', 'core', { fetch })).rejects.toBeInstanceOf(TangledError);
		await expect(getSnippet('oppi.li', '3lvy2qbitmw22', { fetch })).rejects.toBeInstanceOf(
			TangledError
		);
		const missing = recordedFetch({ [PROFILES]: { status: 400, body: { error: 'Invalid' } } });
		await expect(getRepo('tangled.org', 'core', { fetch: missing })).rejects.toThrow();
	});
});

describe('issues and pull requests', () => {
	it('reads an open issue with its comment count', async () => {
		const issue = await getIssue('tangled.org', 'core', 4929, { fetch: recordedFetch() });
		expect(issue).toMatchObject({
			kind: 'issue',
			number: 4929,
			state: 'open',
			title: 'Optionally hide org account from assignee typeaheads',
			author: { handle: 'boltless.me' },
			repo: { name: 'core', owner: { handle: 'tangled.org' } },
			url: 'https://tangled.org/tangled.org/core/issues/4929'
		});
		expect(issue?.comments).toBeTypeOf('number');
	});

	it('tells a merged pull request from a closed one', async () => {
		const fetch = recordedFetch();
		const merged = await getIssue('tangled.org', 'core', 4937, { fetch });
		const closed = await getIssue('tangled.org', 'core', 4894, { fetch });
		expect(merged).toMatchObject({
			kind: 'pull',
			state: 'merged',
			targetBranch: 'op/cli-ci-test',
			comments: 1,
			url: 'https://tangled.org/tangled.org/core/pulls/4937'
		});
		expect(closed).toMatchObject({ kind: 'pull', state: 'closed' });
	});

	it('calls an issue closed as done completed, and a state it does not know unknown', async () => {
		const issue = await getIssue('tangled.org', 'core', 4889, { fetch: recordedFetch() });
		expect(issue).toMatchObject({ kind: 'issue', state: 'completed' });
		const draft = structuredClone(recordedBody('ticket 4929')) as { state: string };
		draft.state = 'draft';
		const fetch = recordedFetch({
			'GET https://api.tangled.org/xrpc/org.tangled.track.getTicketView': {
				status: 200,
				body: draft
			}
		});
		await expect(getIssue('tangled.org', 'core', 4929, { fetch })).resolves.toMatchObject({
			state: 'unknown'
		});
	});

	it('finds a pull request through an issue link: they share their numbers', async () => {
		const pull = await getIssue('tangled.org', 'core', 4937, { fetch: recordedFetch() });
		expect(pull?.kind).toBe('pull');
	});
});

describe('commits and files', () => {
	const commit = {
		sha: SHA,
		subject: 'knot2: single integration test binary per crate, & running w/ nextest',
		author: { name: 'Lewis', did: 'did:plc:3fwecdnvtcscjnrx2p4n7alz' },
		repo: { name: 'core', owner: { handle: 'tangled.org' } },
		url: `https://tangled.org/tangled.org/core/commit/${SHA}`
	};

	it('reads a commit by its full hash through Tangled’s API', async () => {
		const fetch = recordedFetch();
		await expect(getCommit('tangled.org', 'core', SHA, { fetch })).resolves.toMatchObject(commit);
		expect(hosts(fetch)).toEqual(['public.api.bsky.app', 'api.tangled.org']);
	});

	it('reads a commit by a short hash from a knot Tangled runs', async () => {
		const fetch = recordedFetch();
		await expect(getCommit('tangled.org', 'core', 'c974f84', { fetch })).resolves.toMatchObject(
			commit
		);
		expect(hosts(fetch)).toContain('knot1.tangled.sh');
	});

	it('asks before reading from any other knot', async () => {
		const fetch = recordedFetch({
			...coreOn('git.example-knot.dev'),
			'GET https://git.example-knot.dev/xrpc/org.tangled.git.listCommits': {
				status: 200,
				body: recordedBody('commit c974f84')
			}
		});
		const error = await getCommit('tangled.org', 'core', 'c974f84', { fetch }).catch((e) => e);
		expect(error).toBeInstanceOf(TangledHostError);
		expect(error.origin).toBe('https://git.example-knot.dev');
		expect(hosts(fetch)).not.toContain('git.example-knot.dev');
		await expect(
			getCommit('tangled.org', 'core', 'c974f84', { fetch, hosts: 'any' })
		).resolves.toMatchObject({ sha: SHA });
		await expect(
			getCommit('tangled.org', 'core', 'c974f84', {
				fetch,
				hosts: (origin) => origin === 'https://git.example-knot.dev'
			})
		).resolves.toMatchObject({ sha: SHA });
		// A full hash needs no knot.
		await expect(getCommit('tangled.org', 'core', SHA, { fetch })).resolves.toMatchObject({
			sha: SHA
		});
	});

	it('never asks a knot that is not a public host', async () => {
		const fetch = recordedFetch(coreOn('localhost'));
		await expect(
			getCommit('tangled.org', 'core', 'c974f84', { fetch, hosts: 'any' })
		).resolves.toBeNull();
		expect(fetch.calls.some((call) => call.includes('localhost'))).toBe(false);
	});

	it('reads the linked lines of a file through Tangled’s API, never the knot', async () => {
		const fetch = recordedFetch(coreOn('git.example-knot.dev'));
		const file = await getFile(
			'tangled.org',
			'core',
			'master',
			'flake.nix',
			{ start: 10, end: 12 },
			{ fetch }
		);
		expect(file).toMatchObject({
			start: 10,
			end: 12,
			lines: 60,
			path: 'flake.nix',
			truncated: false
		});
		expect(file?.text.split('\n')).toHaveLength(3);
		expect(file?.url).toBe('https://tangled.org/tangled.org/core/blob/master/flake.nix#L10-12');
		expect(hosts(fetch)).toEqual(['public.api.bsky.app', 'api.tangled.org']);
	});

	it('reads the start of a file without lines, and nothing past its end', async () => {
		const fetch = recordedFetch();
		const file = await getFile('tangled.org', 'core', 'master', 'flake.nix', undefined, { fetch });
		expect(file).toMatchObject({ start: 1, end: 60, lines: 60 });
		await expect(
			getFile('tangled.org', 'core', 'master', 'flake.nix', { start: 61, end: 70 }, { fetch })
		).resolves.toBeNull();
	});

	it('shows no binary file', async () => {
		const fetch = recordedFetch({ [BLOB]: { status: 200, text: '\u0089PNG\u0000\u0000' } });
		await expect(
			getFile('tangled.org', 'core', 'master', 'logo.png', undefined, { fetch })
		).resolves.toBeNull();
	});

	it('cuts long files, long lines and large text, and says so', async () => {
		const many = Array.from({ length: 5000 }, (_, index) => `line ${index + 1}`).join('\n');
		const read = (text: string, lines?: { start: number; end: number }) =>
			getFile('tangled.org', 'core', 'master', 'big.txt', lines, {
				fetch: recordedFetch({ [BLOB]: { status: 200, text } })
			});
		const long = await read(many);
		expect(long).toMatchObject({ start: 1, end: MAX_CODE_LINES, lines: 5000, truncated: true });
		expect(long?.text.split('\n')).toHaveLength(MAX_CODE_LINES);
		await expect(read(many, { start: 10, end: 12 })).resolves.toMatchObject({ truncated: false });

		const wide = await read(`${'x'.repeat(5000)}\nshort`);
		expect(wide?.text).toBe(`${'x'.repeat(1000)}…\nshort`);
		expect(wide?.truncated).toBe(true);

		const heavy = await read(Array.from({ length: 300 }, () => 'é'.repeat(500)).join('\n'));
		expect(new TextEncoder().encode(heavy!.text).byteLength).toBeLessThanOrEqual(MAX_CODE_BYTES);
		expect(heavy).toMatchObject({ truncated: true, lines: 300 });
		expect(heavy!.end).toBeLessThan(300);
	});
});

describe('snippets', () => {
	it('reads a snippet in the current form, its text from a PDS Bluesky runs', async () => {
		const fetch = recordedFetch();
		const snippet = await getSnippet('oppi.li', '3lvy2qbitmw22', { fetch });
		expect(snippet).toMatchObject({
			collection: 'org.tangled.snippet.string',
			uri: `at://${OPPI}/org.tangled.snippet.string/3lvy2qbitmw22`,
			name: 'scanner.go',
			description: 'sql struct scanner with reflection and iterators',
			author: { did: OPPI, handle: 'oppi.li' },
			url: 'https://tangled.org/strings/oppi.li/3lvy2qbitmw22',
			truncated: false
		});
		expect(snippet?.text).toMatch(/^type Scanner\[T any\] struct/);
		expect(snippet?.lines).toBe(snippet?.text.split('\n').length);
	});

	it('reads an older snippet that Tangled shows in the current form', async () => {
		const snippet = await getSnippet('toms.tngl.sh', '3lvvzy4fycu22', { fetch: recordedFetch() });
		expect(snippet).toMatchObject({
			collection: 'sh.tangled.string',
			uri: `at://${OLD}/sh.tangled.string/3lvvzy4fycu22`,
			name: 'hello.js',
			text: 'console.log("hello world!")'
		});
		expect(snippet?.description).toBeUndefined();
	});

	it('shows no snippet Tangled does not list, and asks its PDS nothing', async () => {
		const fetch = recordedFetch({
			[GET_STRING]: { status: 404, body: { error: 'RecordNotFound' } }
		});
		// The older record is still on the PDS, but no moderation has seen it.
		await expect(getSnippet(OLD, '3lvvzy4fycu22', { fetch })).resolves.toBeNull();
		expect(hosts(fetch)).toEqual(['api.tangled.org', 'public.api.bsky.app']);
	});

	it('throws when Tangled cannot say, so the link stays', async () => {
		const fetch = recordedFetch({ [GET_STRING]: { status: 503, body: { error: 'Unavailable' } } });
		await expect(getSnippet('oppi.li', '3lvy2qbitmw22', { fetch })).rejects.toBeInstanceOf(
			TangledError
		);
		expect(hosts(fetch)).not.toContain('plc.directory');
	});

	it('never contacts a did:web host for a link alone', async () => {
		const fetch = recordedFetch({
			[GET_STRING]: { status: 404, body: { error: 'RecordNotFound' } }
		});
		await expect(
			getSnippet('did:web:sender-owned.dev', 'anything', { fetch, hosts: 'any' })
		).resolves.toBeNull();
		expect(hosts(fetch)).not.toContain('sender-owned.dev');
	});

	it('asks before reading from a PDS or did:web host neither Tangled nor Bluesky runs', async () => {
		const listed = structuredClone(
			recordedBody('snippet oppi.li/3lvy2qbitmw22 (current form)')
		) as { uri: string };
		const web = 'did:web:snippets.example-pds.dev';
		const fetch = recordedFetch(
			{
				[GET_STRING]: { status: 200, body: listed },
				'GET https://snippets.example-pds.dev/.well-known/did.json': {
					status: 200,
					body: {
						id: web,
						service: [
							{
								id: '#atproto_pds',
								type: 'AtprotoPersonalDataServer',
								serviceEndpoint: 'https://snippets.example-pds.dev'
							}
						]
					}
				},
				'GET https://snippets.example-pds.dev/xrpc/com.atproto.sync.getBlob': {
					status: 200,
					text: 'echo hello'
				}
			},
			{ profiles: { [web]: { handle: 'snippets.example-pds.dev' } } }
		);
		await expect(getSnippet(web, '3lvy2qbitmw22', { fetch })).rejects.toBeInstanceOf(
			TangledHostError
		);
		expect(hosts(fetch)).not.toContain('snippets.example-pds.dev');
		await expect(getSnippet(web, '3lvy2qbitmw22', { fetch, hosts: 'any' })).resolves.toMatchObject({
			text: 'echo hello'
		});
	});

	it('cuts a long snippet as it cuts files', async () => {
		const fetch = recordedFetch({
			'GET https://grisette.us-west.host.bsky.network/xrpc/com.atproto.sync.getBlob': {
				status: 200,
				text: Array.from({ length: 1000 }, (_, index) => `${index}`).join('\n')
			}
		});
		const snippet = await getSnippet('oppi.li', '3lvy2qbitmw22', { fetch });
		expect(snippet).toMatchObject({ lines: 1000, truncated: true });
		expect(snippet?.text.split('\n')).toHaveLength(MAX_CODE_LINES);
	});
});

describe('requests', () => {
	it('end after the timeout, the caller’s signal, or both', async () => {
		const seen: AbortSignal[] = [];
		const fetch = vi.fn(
			(_url: string, init: RequestInit) =>
				new Promise<Response>((_, reject) => {
					seen.push(init.signal!);
					init.signal!.addEventListener('abort', () => reject(init.signal!.reason));
				})
		) as unknown as typeof globalThis.fetch;
		const timedOut = await getRepo('tangled.org', 'core', { fetch, timeout: 30 }).catch((e) => e);
		expect(timedOut).toBeInstanceOf(DOMException);
		expect(timedOut.name).toBe('TimeoutError');
		expect(seen.every((signal) => signal.aborted)).toBe(true);

		const controller = new AbortController();
		const pending = getRepo('tangled.org', 'core', { fetch, signal: controller.signal });
		controller.abort(new Error('gone'));
		await expect(pending).rejects.toThrow('gone');
	});

	it('end a body that trickles in, even from a fetch that ignores the signal', async () => {
		const trickle = () =>
			new ReadableStream({
				async pull(controller) {
					await new Promise((resolve) => setTimeout(resolve, 20));
					controller.enqueue(new Uint8Array([0x20]));
				}
			});
		const fetch = async (url: string, init: RequestInit) =>
			url.includes('temp.git.getBlob')
				? new Response(trickle(), { status: 200 })
				: recordedFetch()(url, init);
		const error = await getFile('tangled.org', 'core', 'master', 'flake.nix', undefined, {
			fetch: fetch as typeof globalThis.fetch,
			timeout: 100
		}).catch((error) => error);
		expect(error).toMatchObject({ name: 'TimeoutError' });
	});

	it('follow no redirect and read no more of a failed answer than they need', async () => {
		let pulled = 0;
		const endless = () =>
			new ReadableStream({
				pull(controller) {
					pulled += 65_536;
					controller.enqueue(new Uint8Array(65_536).fill(0x20));
				}
			});
		const redirects: (RequestRedirect | undefined)[] = [];
		const knot = async (url: string, init: RequestInit) => {
			redirects.push(init.redirect);
			if (new URL(url).host === 'knot1.tangled.sh')
				return new Response(endless(), { status: url.includes('listCommits') ? 500 : 404 });
			return recordedFetch()(url, init);
		};
		await expect(
			getCommit('tangled.org', 'core', 'c974f84', { fetch: knot as typeof fetch })
		).rejects.toMatchObject({ status: 500 });
		expect(pulled).toBeLessThan(1_000_000);
		expect(redirects.every((redirect) => redirect === 'manual')).toBe(true);

		const api = async (url: string, init: RequestInit) =>
			new URL(url).host === 'api.tangled.org'
				? new Response(endless(), { status: 502 })
				: recordedFetch()(url, init);
		pulled = 0;
		await expect(
			getRepo('tangled.org', 'core', { fetch: api as typeof fetch })
		).rejects.toMatchObject({ status: 502 });
		expect(pulled).toBeLessThan(1_000_000);
	});

	it('treat a redirect as a failure', async () => {
		const fetch = async (url: string, init: RequestInit) =>
			new URL(url).host === 'knot1.tangled.sh'
				? Object.defineProperty(new Response(null, { status: 200 }), 'type', {
						value: 'opaqueredirect'
					})
				: recordedFetch()(url, init);
		await expect(
			getCommit('tangled.org', 'core', 'c974f84', { fetch: fetch as typeof globalThis.fetch })
		).rejects.toBeInstanceOf(TangledError);
	});

	it('know the hosts Tangled and Bluesky run', () => {
		expect(isTangledHost('https://knot1.tangled.sh')).toBe(true);
		expect(isTangledHost('https://grisette.us-west.host.bsky.network')).toBe(true);
		expect(isTangledHost('https://tngl.sh')).toBe(true);
		expect(isTangledHost('https://tangled.sh.example.dev')).toBe(false);
		expect(isTangledHost('https://evil-tngl.sh')).toBe(false);
		expect(isTangledHost('http://knot1.tangled.sh')).toBe(false);
	});
});

describe('activity', () => {
	it('reads months newest first, busiest repositories first', async () => {
		const { months, truncated } = await getActivity(
			'oppi.li',
			{ months: 3 },
			{ fetch: recordedFetch() }
		);
		expect(truncated).toBe(false);
		expect(months).toHaveLength(3);
		expect(months[0].start).toBe('2026-12-01T00:00:00.000000Z');
		for (const month of months) {
			const counts = month.commitRepos.map((entry) => entry.commits);
			expect(counts).toEqual([...counts].sort((a, b) => b - a));
		}
		const december = months[0];
		expect(december.commitRepos[0]).toMatchObject({
			commits: 142,
			repo: { name: 'core', owner: { handle: 'tangled.org' } }
		});
		expect(december.repos[0]).toMatchObject({ kind: 'created', repo: { name: 'clap-man' } });
		expect(december.pulls[0]).toMatchObject({
			state: 'merged',
			number: 4872,
			url: 'https://tangled.org/tangled.org/core/pulls/4872'
		});
		expect(december.issues[0]).toMatchObject({ state: 'open', number: 4875 });
	});
});

describe('stars', () => {
	it('finds the viewer’s star', async () => {
		await expect(getStar(OPPI, CORE, { fetch: recordedFetch() })).resolves.toBe(
			`at://${OPPI}/org.tangled.feed.star/3mmqsph32yf22`
		);
	});

	it('builds the star record from the lexicon', () => {
		expect(starRecord(CORE, '2026-12-10T12:00:00.000Z')).toEqual({
			$type: 'org.tangled.feed.star',
			subject: { $type: 'org.tangled.feed.star#repo', identity: CORE },
			createdAt: '2026-12-10T12:00:00.000Z'
		});
		expect(() => starRecord('tangled.org')).toThrow();
	});

	it('writes and deletes through the app’s writer', async () => {
		const write = {
			create: vi.fn(async (collection: string) => ({
				uri: `at://${OPPI}/${collection}/3abc`
			})),
			delete: vi.fn(async () => {})
		};
		const uri = await starRepo(write, CORE);
		expect(uri).toBe(`at://${OPPI}/org.tangled.feed.star/3abc`);
		expect(write.create).toHaveBeenCalledWith(
			'org.tangled.feed.star',
			expect.objectContaining({ subject: { $type: 'org.tangled.feed.star#repo', identity: CORE } })
		);
		await unstarRepo(write, uri);
		expect(write.delete).toHaveBeenCalledWith(uri);
		await expect(unstarRepo(write, `at://${OPPI}/app.bsky.feed.post/3abc`)).rejects.toThrow();
	});
});

it('resolves handles on the AppView and takes DIDs as they are', async () => {
	const fetch = recordedFetch();
	await expect(resolveDid('Oppi.li', { fetch })).resolves.toBe(OPPI);
	await expect(resolveDid(OPPI, { fetch })).resolves.toBe(OPPI);
	await expect(resolveDid('not a handle', { fetch })).resolves.toBeNull();
	expect(fetch.calls).toEqual([
		'GET https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=oppi.li'
	]);
});
