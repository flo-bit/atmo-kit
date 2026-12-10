import { describe, expect, it, vi } from 'vitest';
import {
	TangledError,
	getActivity,
	getCommit,
	getFile,
	getIssue,
	getRepo,
	getRepos,
	getSnippet,
	getStar,
	resolveDid,
	starRecord,
	starRepo,
	unstarRepo
} from '../lib/tangled-data.js';
import { recordedFetch } from '../playground/tangled/fixtures.js';

const OPPI = 'did:plc:qfpnj4og54vl56wngdriaxug';
const CORE = 'did:plc:j5hmlfdrwkvtxm7cjmu7j2is';
const OLD = 'did:plc:bd3myefu7fliw2q3cgpxtps4';

describe('repositories', () => {
	it('reads a repository with its stars, language, forks and open issues and pulls', async () => {
		const fetch = recordedFetch();
		const repo = await getRepo('tangled.org', 'core', { fetch });
		expect(repo).toMatchObject({
			did: CORE,
			name: 'core',
			owner: { did: 'did:plc:wshs7t2adsemcrrd4snkeqli', handle: 'tangled.org' },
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
		// The handle resolves first, then one request brings the record and its counts.
		expect(fetch.calls).toHaveLength(2);
	});

	it('reads a fork of a Tangled repository, which has no stars', async () => {
		const repo = await getRepo('oppi.li', 'jacquard-fork', { fetch: recordedFetch() });
		expect(repo).toMatchObject({ name: 'jacquard-fork', stars: 0, language: 'Rust' });
		expect(repo?.source).toEqual({
			kind: 'tangled',
			did: 'did:plc:wdwjpjdnpdenmzxodlngrn56',
			name: 'jacquard',
			owner: expect.objectContaining({
				did: 'did:plc:xasnlahkri4ewmbuzly2rlc5',
				handle: 'boltless.me'
			}),
			url: 'https://tangled.org/boltless.me/jacquard'
		});
	});

	it('reads a fork of a repository elsewhere', async () => {
		const repo = await getRepo('oppi.li', 'chroma', { fetch: recordedFetch() });
		expect(repo?.source).toEqual({
			kind: 'external',
			url: 'https://github.com/oppiliappan/chroma.git'
		});
	});

	it('answers null for a repository that does not exist', async () => {
		const fetch = recordedFetch({
			'POST https://api.tangled.org/xrpc/org.tangled.query.enrichResponse': {
				status: 404,
				body: { error: 'RecordNotFound', message: 'record not found' }
			}
		});
		await expect(getRepo('tangled.org', 'nope', { fetch })).resolves.toBeNull();
	});

	it('throws when Tangled fails, so an embed can try again later', async () => {
		const fetch = recordedFetch({
			'POST https://api.tangled.org/xrpc/org.tangled.query.enrichResponse': {
				status: 502,
				body: { error: 'UpstreamFailure', message: 'try again' }
			}
		});
		await expect(getRepo('tangled.org', 'core', { fetch })).rejects.toBeInstanceOf(TangledError);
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

	it('calls an issue closed as done completed', async () => {
		const issue = await getIssue('tangled.org', 'core', 4889, { fetch: recordedFetch() });
		expect(issue).toMatchObject({ kind: 'issue', state: 'completed' });
	});

	it('finds a pull request through an issue link: they share their numbers', async () => {
		const pull = await getIssue('tangled.org', 'core', 4937, { fetch: recordedFetch() });
		expect(pull?.kind).toBe('pull');
	});
});

describe('commits and files', () => {
	it('reads a commit from the knot by its short hash', async () => {
		const commit = await getCommit('tangled.org', 'core', 'c974f84', { fetch: recordedFetch() });
		expect(commit).toMatchObject({
			sha: 'c974f8494a73125a23bb5da8fae9c54bd9649988',
			subject: 'knot2: single integration test binary per crate, & running w/ nextest',
			author: { name: 'Lewis', did: 'did:plc:3fwecdnvtcscjnrx2p4n7alz' },
			repo: { name: 'core', owner: { handle: 'tangled.org' } },
			url: 'https://tangled.org/tangled.org/core/commit/c974f8494a73125a23bb5da8fae9c54bd9649988'
		});
	});

	it('reads the linked lines of a file', async () => {
		const file = await getFile(
			'tangled.org',
			'core',
			'master',
			'flake.nix',
			{ start: 10, end: 12 },
			{ fetch: recordedFetch() }
		);
		expect(file).toMatchObject({ start: 10, end: 12, lines: 60, path: 'flake.nix' });
		expect(file?.text.split('\n')).toHaveLength(3);
		expect(file?.url).toBe('https://tangled.org/tangled.org/core/blob/master/flake.nix#L10-12');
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
		const fetch = recordedFetch({
			'GET https://knot1.tangled.sh/xrpc/org.tangled.git.getBlob?repo=did%3Aplc%3Aj5hmlfdrwkvtxm7cjmu7j2is&ref=master&path=logo.png':
				{ status: 200, text: '\u0089PNG\u0000\u0000' }
		});
		await expect(
			getFile('tangled.org', 'core', 'master', 'logo.png', undefined, { fetch })
		).resolves.toBeNull();
	});

	it('never asks a knot that is not a public host', async () => {
		const fetch = recordedFetch({
			'POST https://api.tangled.org/xrpc/org.tangled.query.enrichResponse': {
				status: 200,
				body: {
					output: {
						uri: `at://${CORE}/org.tangled.repo.manifest/self`,
						knot: 'localhost',
						value: {
							$type: 'org.tangled.repo.manifest',
							declaration: { name: 'local', owner: 'did:plc:wshs7t2adsemcrrd4snkeqli' }
						}
					},
					data: {}
				}
			}
		});
		await expect(getCommit('tangled.org', 'local', 'c974f84', { fetch })).resolves.toBeNull();
		expect(fetch.calls.some((call) => call.includes('localhost'))).toBe(false);
	});
});

describe('snippets', () => {
	it('reads a snippet in the current form, its text from the PDS', async () => {
		const snippet = await getSnippet('oppi.li', '3lvy2qbitmw22', { fetch: recordedFetch() });
		expect(snippet).toMatchObject({
			collection: 'org.tangled.snippet.string',
			uri: `at://${OPPI}/org.tangled.snippet.string/3lvy2qbitmw22`,
			name: 'scanner.go',
			description: 'sql struct scanner with reflection and iterators',
			author: { did: OPPI, handle: 'oppi.li' },
			url: 'https://tangled.org/strings/oppi.li/3lvy2qbitmw22'
		});
		expect(snippet?.text).toMatch(/^type Scanner\[T any\] struct/);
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

	it('reads an older snippet Tangled does not know, from the PDS alone', async () => {
		const fetch = recordedFetch({
			[`GET https://api.tangled.org/xrpc/org.tangled.string.getString?uri=at%3A%2F%2F${OLD.replaceAll(':', '%3A')}%2Forg.tangled.snippet.string%2F3lvvzy4fycu22`]:
				{ status: 404, body: { error: 'RecordNotFound' } },
			[`GET https://tngl.sh/xrpc/com.atproto.repo.getRecord?repo=${OLD.replaceAll(':', '%3A')}&collection=org.tangled.snippet.string&rkey=3lvvzy4fycu22`]:
				{ status: 400, body: { error: 'RecordNotFound' } }
		});
		const snippet = await getSnippet(OLD, '3lvvzy4fycu22', { fetch });
		expect(snippet).toMatchObject({ collection: 'sh.tangled.string', name: 'hello.js' });
		expect(snippet?.author).toEqual({ did: OLD });
		expect(snippet?.url).toBe(`https://tangled.org/strings/${OLD}/3lvvzy4fycu22`);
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
