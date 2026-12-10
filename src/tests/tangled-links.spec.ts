import { describe, expect, it } from 'vitest';
import { parseTangledLines, parseTangledLink, tangledUrl } from '../lib/tangled-data.js';

const parse = (path: string, origin = 'https://tangled.org') =>
	parseTangledLink(`${origin}${path}`);

describe('parseTangledLink', () => {
	it('reads repositories by handle, @handle or DID, on tangled.org and tangled.sh', () => {
		expect(parse('/tangled.org/core')).toMatchObject({
			kind: 'repo',
			owner: 'tangled.org',
			repo: 'core'
		});
		expect(parse('/@Tangled.org/core/')).toMatchObject({ owner: 'tangled.org', repo: 'core' });
		expect(parse('/did:plc:wshs7t2adsemcrrd4snkeqli/core')).toMatchObject({
			owner: 'did:plc:wshs7t2adsemcrrd4snkeqli'
		});
		expect(parse('/tangled.org/core', 'https://tangled.sh')?.kind).toBe('repo');
		expect(parse('/tangled.org/core', 'https://www.tangled.org')?.kind).toBe('repo');
	});

	it('reads issues and pull requests, with or without a round', () => {
		expect(parse('/tangled.org/core/issues/4929')).toMatchObject({ kind: 'issue', number: 4929 });
		expect(parse('/tangled.org/core/pulls/4937')).toMatchObject({ kind: 'pull', number: 4937 });
		expect(parse('/tangled.org/core/pulls/4937/latest')).toMatchObject({ number: 4937 });
		expect(parse('/tangled.org/core/pulls/4937/1/2')).toMatchObject({ number: 4937 });
		expect(parse('/tangled.org/core/issues/4929#comment-3')).toMatchObject({ number: 4929 });
		expect(parse('/tangled.org/core/issues/new')).toBeNull();
		expect(parse('/tangled.org/core/pulls/0')).toBeNull();
	});

	it('reads commits by full or short hash', () => {
		expect(
			parse('/tangled.org/core/commit/C974F8494A73125A23BB5DA8FAE9C54BD9649988')
		).toMatchObject({ kind: 'commit', sha: 'c974f8494a73125a23bb5da8fae9c54bd9649988' });
		expect(parse('/tangled.org/core/commit/c974f84')).toMatchObject({ sha: 'c974f84' });
		expect(parse('/tangled.org/core/commit/main')).toBeNull();
	});

	it('reads files with the line anchors Tangled writes and reads', () => {
		expect(parse('/tangled.org/core/blob/master/flake.nix#L10-20')).toMatchObject({
			kind: 'file',
			ref: 'master',
			path: 'flake.nix',
			lines: { start: 10, end: 20 }
		});
		expect(parse('/tangled.org/core/blob/master/a/b%20c.ts#L7')).toMatchObject({
			path: 'a/b c.ts',
			lines: { start: 7, end: 7 }
		});
		expect(parse('/tangled.org/core/blob/v1.0/x.go#L9-L3')).toMatchObject({
			ref: 'v1.0',
			lines: { start: 3, end: 9 }
		});
		const whole = parse('/tangled.org/core/blob/master/flake.nix');
		expect(whole?.kind).toBe('file');
		expect(whole && 'lines' in whole).toBe(false);
		expect(parse('/tangled.org/core/blob/master')).toBeNull();
	});

	it('reads snippets by handle or DID', () => {
		expect(parse('/strings/oppi.li/3lvy2qbitmw22')).toMatchObject({
			kind: 'snippet',
			actor: 'oppi.li',
			rkey: '3lvy2qbitmw22'
		});
		expect(parse('/strings/did:plc:qfpnj4og54vl56wngdriaxug/3lvy2qbitmw22')).toMatchObject({
			actor: 'did:plc:qfpnj4og54vl56wngdriaxug'
		});
		expect(parse('/strings/oppi.li')).toBeNull();
		expect(parse('/strings/oppi.li/3lvy2qbitmw22/raw')).toBeNull();
	});

	it('leaves other links alone', () => {
		for (const href of [
			'https://example.com/tangled.org/core',
			'https://tangled.org/docs/contributing',
			'https://tangled.org/tangled.org',
			'https://tangled.org/tangled.org/core/tree/master/knot2',
			'https://tangled.org:8443/tangled.org/core',
			'ftp://tangled.org/tangled.org/core',
			'not a link'
		])
			expect(parseTangledLink(href)).toBeNull();
	});
});

describe('tangledUrl', () => {
	it('builds the page of each kind, keeping DIDs readable', () => {
		const owner = 'tangled.org';
		expect(tangledUrl({ kind: 'repo', owner, repo: 'core' })).toBe(
			'https://tangled.org/tangled.org/core'
		);
		expect(tangledUrl({ kind: 'pull', owner, repo: 'core', number: 4937 })).toBe(
			'https://tangled.org/tangled.org/core/pulls/4937'
		);
		expect(
			tangledUrl({
				kind: 'file',
				owner,
				repo: 'core',
				ref: 'master',
				path: 'a/b c.ts',
				lines: { start: 3, end: 9 }
			})
		).toBe('https://tangled.org/tangled.org/core/blob/master/a/b%20c.ts#L3-9');
		expect(
			tangledUrl({ kind: 'snippet', actor: 'did:plc:qfpnj4og54vl56wngdriaxug', rkey: 'x' })
		).toBe('https://tangled.org/strings/did:plc:qfpnj4og54vl56wngdriaxug/x');
	});

	it('round-trips through parseTangledLink', () => {
		const link = parse('/tangled.org/core/blob/master/flake.nix#L10-20')!;
		expect(parseTangledLink(tangledUrl(link))).toEqual(link);
	});
});

it('parseTangledLines ignores anchors that are not lines', () => {
	expect(parseTangledLines('#L0')).toBeUndefined();
	expect(parseTangledLines('#readme')).toBeUndefined();
	expect(parseTangledLines('#L4-4')).toEqual({ start: 4, end: 4 });
});
