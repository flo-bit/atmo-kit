import { afterEach, describe, expect, it, vi } from 'vitest';
import { attachAtproto, pinnedTile, validPolicy, type TileAtproto } from '../lib/tiles/atproto.js';
import { checkTileNetwork } from '../lib/tiles/network.js';
import { createTileHost } from '../lib/tiles/host.js';
import { parseTilePointer } from '../lib/tiles/pointer.js';

const author = 'did:plc:izttpdp3l6vss5crelt5kcux';
const account = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const space = `at:space/${author}/community.lexicon.calendar.collection/party`;
const target = { collection: 'community.lexicon.calendar.rsvp', rkey: 'answer' };
const put = { ...target, record: { $type: target.collection, status: 'going' } };
const actions = 'action=create&action=update&action=delete';
const repoScope = `repo:${target.collection}?${actions}`;
const spaceScope = `space:community.lexicon.calendar.collection?authority=*&collection=${target.collection}&${actions}`;
const readScope = `repo:${target.collection}?action=read&repos=author&rkey=answer`;
const uri = `at://${author}/${target.collection}/answer`;
const stops: AbortController[] = [];
afterEach(() => {
	for (const stop of stops.splice(0)) stop.abort();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

function run(
	overrides: Partial<TileAtproto> = {},
	scopes = [repoScope, spaceScope, readScope],
	canPrompt?: () => boolean,
	loadedAuthor = author,
	pointerAuthor = author
) {
	const stop = new AbortController();
	stops.push(stop);
	const sendProtocol = vi.fn();
	const channel = Object.assign(new EventTarget(), {
		sendProtocol,
		url: `at://${loadedAuthor}/ing.dasl.masl/demo`,
		cid: 'bafyrei' + 'a'.repeat(52),
		manifest: { protocols: { atproto: { scopes } } }
	});
	const describe = vi.fn<NonNullable<TileAtproto['write']>['describe']>(() => 'Go?');
	const commit = vi.fn(async () => ({
		uri: `at://${account}/${target.collection}/answer`,
		cid: 'new',
		secret: 'private'
	}));
	const get = vi.fn(async () => ({ uri, cid: 'version', value: put.record, secret: 'private' }));
	const confirm = vi.fn(async () => true);
	const policy: TileAtproto = {
		network: 'standard',
		access: 'write',
		params: { record: uri },
		account,
		read: { ...target, repo: author, get },
		write: { ...target, describe, commit },
		...overrides
	};
	const failure = vi.fn();
	const update = attachAtproto(
		channel as unknown as Parameters<typeof attachAtproto>[0],
		pointerAuthor,
		policy,
		stop.signal,
		confirm,
		failure,
		canPrompt
	);
	const send = (kind: string, payload?: unknown) =>
		channel.dispatchEvent(
			Object.assign(new Event('protocol'), { kind, protocol: 'atproto', payload })
		);
	const last = () => sendProtocol.mock.calls.at(-1)?.[2];
	let n = 0;
	const request = async (op: string, args: unknown, id = `a${++n}`) => {
		send('request', { id, op, args });
		await new Promise((resolve) => setTimeout(resolve, 0));
		return last();
	};
	return {
		policy,
		stop,
		send,
		last,
		request,
		update,
		confirm,
		describe,
		commit,
		get,
		sendProtocol,
		failure
	};
}

describe('trusted private event', () => {
	const event = 'community.lexicon.calendar.event';
	const record = `${space}/${author}/${event}/party`;
	const cid = 'bafyrei' + 'b'.repeat(51) + 'a';
	const params = {
		space,
		record,
		cid,
		value: { $type: event, name: 'Dinner' },
		rsvpRkey: 'party',
		rsvp: null
	};
	const context: TileAtproto = {
		network: 'standard',
		access: 'context',
		trustedEventAuthor: author,
		params
	};
	const slot = { space, collection: target.collection, rkey: 'party' };
	const answer = {
		$type: slot.collection,
		status: `${slot.collection}#going`,
		subject: { uri: record, cid }
	};
	const writer = () => ({
		...slot,
		describe: vi.fn(() => 'Go?'),
		commit: vi.fn(async () => ({
			uri: `${space}/${account}/${slot.collection}/party`,
			cid: 'saved'
		}))
	});

	it('requires explicit trust, a matching loaded author and exact single-event binding', () => {
		expect(validPolicy(context, 'standard', author)).toBe(true);
		expect(validPolicy(context, 'standard', account)).toBe(false);
		expect(validPolicy(context, 'none', author)).toBe(false);
		expect(validPolicy({ ...context, trustedEventAuthor: undefined }, 'standard', author)).toBe(
			false
		);
		expect(() =>
			run({ ...context, read: undefined, write: undefined }, undefined, undefined, account)
		).toThrow('Invalid event tile');
		const foreign = space.replace(author, account);
		for (const patch of [
			{ space: undefined },
			{ space: foreign, record: record.replace(space, foreign) },
			{ space: space.replace('calendar', 'other'), record: record.replace('calendar', 'other') },
			{ record: record.replace(`/${event}/party`, `/${event}/other`) },
			{ record: `${space}/${account}/${event}/party` },
			{ record: record + '?x' },
			{ record: uri },
			{ cid: undefined },
			{ cid: 'invalid' },
			{ value: { $type: target.collection } },
			{ visibility: 'public' },
			{ value: { ...params.value, visibility: 'public' } },
			{ counts: { going: 1, interested: 0 } },
			{ rsvpRkey: 'other' },
			{ account }
		])
			expect(validPolicy({ ...context, params: { ...params, ...patch } }, 'standard', author)).toBe(
				false
			);
	});

	const publisher = 'did:web:presets.example';
	it('requires both the verified host and the exact trusted publisher', () => {
		const preset = { ...context, trustedTilePublisher: publisher };
		expect(validPolicy(preset, 'standard', publisher)).toBe(true);
		expect(validPolicy(preset, 'standard', author)).toBe(false);
		expect(validPolicy(preset, 'standard', account)).toBe(false);
		expect(validPolicy({ ...preset, network: 'none' }, 'none', publisher)).toBe(false);
		expect(
			validPolicy({ ...preset, params: {}, trustedEventAuthor: undefined }, 'standard', publisher)
		).toBe(false);
		for (const patch of [
			{ trustedTilePublisher: 'presets.example' },
			{ trustedEventAuthor: publisher },
			{
				params: {
					...params,
					space: space.replace(author, publisher),
					record: record.replace(author, publisher)
				}
			},
			{ params: { ...params, record: `${space}/${publisher}/${event}/party` } },
			{ read: { ...slot, repo: account, get: vi.fn() } }
		])
			expect(validPolicy({ ...preset, ...patch }, 'standard', publisher)).toBe(false);
		expect(() =>
			run({ ...preset, read: undefined, write: undefined }, undefined, undefined, author, publisher)
		).toThrow('Invalid event tile');
	});

	it('revokes a channel even when changing to explicit trust of the same publisher', () => {
		const t = run({ ...context, read: undefined, write: undefined });
		t.update({ ...t.policy, trustedTilePublisher: author });
		expect(t.failure).toHaveBeenCalledOnce();
	});

	it('only supplies a valid own RSVP to an authenticated viewer', () => {
		const rsvp = { status: 'going', rkey: 'party' };
		const answered = { ...context, params: { ...params, rsvp } };
		expect(validPolicy(answered, 'standard', author)).toBe(false);
		expect(validPolicy({ ...answered, account }, 'standard', author)).toBe(true);
		for (const patch of [{ status: 'invalid' }, { rkey: 'other' }, { account }]) {
			const invalid = { ...params, rsvp: { ...rsvp, ...patch } };
			expect(validPolicy({ ...context, account, params: invalid }, 'standard', author)).toBe(false);
		}
	});

	it('refuses sign-in alongside an account or a write adapter', () => {
		const signIn = { scope: spaceScope, prompt: vi.fn() };
		const write = writer();
		for (const patch of [{ account }, { write }, { access: 'write' as const, account, write }])
			expect(validPolicy({ ...context, signIn, ...patch }, 'standard', author)).toBe(false);
	});

	it('offers only the exact sign-in scope to a guest and stops on trust changes', async () => {
		const prompt = vi.fn(async () => 'deferred' as const);
		const guest = { ...context, account: undefined, read: undefined, write: undefined };
		expect(
			validPolicy({ ...guest, signIn: { scope: repoScope, prompt } }, 'standard', author)
		).toBe(false);
		const t = run({ ...guest, signIn: { scope: spaceScope, prompt } }, undefined, () => true);
		t.send('ready');
		expect(t.last()).toMatchObject({
			params,
			scopes: [],
			describe: { scopes: { [spaceScope]: 'not-signed-in' } }
		});
		expect((await t.request('putRecord', { ...slot, record: answer })).result).toBe('not-offered');
		t.update({ ...guest, trustedEventAuthor: account });
		expect(t.failure).toHaveBeenCalledOnce();
	});

	it('refuses any read, missing account, or write outside the one RSVP slot', () => {
		const write = writer();
		const policy = { ...context, access: 'write' as const, account, write };
		for (const patch of [
			{ access: 'read' as const },
			{ read: { ...slot, repo: account, get: vi.fn() } },
			{ account: undefined },
			{ write: undefined },
			{ write: { ...write, space: undefined } },
			{ write: { ...write, space: space + 'x' } },
			{ write: { ...write, collection: event } },
			{ write: { ...write, rkey: 'other' } }
		])
			expect(validPolicy({ ...policy, ...patch }, 'standard', author)).toBe(false);
	});

	it.each([undefined, publisher])(
		'checks the subject and hides the writer with publisher %s',
		async (trustedTilePublisher) => {
			const write = writer();
			const readSelf = 'space:community.lexicon.calendar.collection?authority=*&action=read_self';
			const did = trustedTilePublisher ?? author;
			const t = run(
				{ ...context, trustedTilePublisher, access: 'write', read: undefined, write },
				[spaceScope, repoScope, readSelf],
				undefined,
				did,
				did
			);
			t.send('ready');
			expect(t.last()).toMatchObject({
				author: { did },
				params,
				scopes: [spaceScope],
				spaces: { [spaceScope]: space }
			});
			expect((await t.request('getRecord', slot)).result).toBe('not-offered');
			for (const subject of [undefined, { uri, cid }, { uri: record, cid: 'stale' }]) {
				expect(
					(await t.request('putRecord', { ...slot, record: { ...answer, subject } })).result
				).toBe('invalid');
			}
			expect(t.confirm).not.toHaveBeenCalled();
			expect(await t.request('putRecord', { ...slot, record: answer })).toEqual({
				id: 'a5',
				result: 'ready'
			});
			expect(t.confirm).toHaveBeenCalledWith('Go?', account, space, expect.any(AbortSignal));
			expect(write.commit).toHaveBeenCalledOnce();
			expect((await t.request('deleteRecord', slot)).result).toBe('ready');
			expect(JSON.stringify(t.sendProtocol.mock.calls)).not.toContain(account);
		}
	);
});

describe('tp-atproto', () => {
	it('requires a strong reference and verifies the returned URL and record CID', () => {
		const url = `at://${author}/ing.dasl.masl/demo`;
		const cid = 'b' + 'a'.repeat(58);
		const pointer = parseTilePointer({ uri: url, cid })!;
		expect(pinnedTile(parseTilePointer(url)!)).toBe(false);
		expect(pinnedTile(pointer, { url, cid })).toBe(true);
		expect(pinnedTile(pointer, { url, cid: 'other' })).toBe(false);
		expect(pinnedTile(pointer, { url: url + 'x', cid })).toBe(false);
	});
	it('waits for ready, sends only host context and revises grants without visitor data', async () => {
		const t = run({ access: 'context' });
		expect((await t.request('putRecord', put)).result).toBe('not-offered');
		t.send('ready');
		expect(t.last()).toMatchObject({
			rev: 1,
			params: { record: uri },
			scopes: [],
			spaces: {},
			author: { did: author }
		});
		expect(JSON.stringify(t.last())).not.toContain(account);
		for (const op of ['getRecord', 'putRecord', 'deleteRecord', 'call', 'open', 'requestAccess'])
			expect((await t.request(op, put)).result).toBe('not-offered');
		t.update({ ...t.policy, access: 'write' });
		expect(t.last()).toMatchObject({
			rev: 2,
			scopes: [repoScope],
			describe: { scopes: { [spaceScope]: 'not-offered' } }
		});
		t.send('access-request', { id: 'consent' });
		expect(t.last().result).toBe('not-offered');
		expect(t.confirm).not.toHaveBeenCalled();
	});
	it('answers requestAccess([scope]) and defers repeat prompts until after dismissal cooldown', async () => {
		const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
		const prompt = vi
			.fn<NonNullable<TileAtproto['signIn']>['prompt']>()
			.mockResolvedValue('declined');
		const t = run(
			{ access: 'context', account: undefined, signIn: { scope: repoScope, prompt } },
			undefined,
			() => true
		);
		t.send('ready');
		expect(t.last()).toMatchObject({
			scopes: [],
			describe: { scopes: { [repoScope]: 'not-signed-in', [spaceScope]: 'not-offered' } }
		});
		expect(prompt).not.toHaveBeenCalled();
		const ask = (id: string) => t.send('access-request', { id, scopes: [repoScope] });
		ask('a1');
		clock.mockReturnValue(10000); // The prompt outlasts the cooldown itself.
		ask('busy');
		expect(t.last()).toEqual({ id: 'busy', result: 'deferred' });
		await vi.waitFor(() =>
			expect(t.sendProtocol).toHaveBeenLastCalledWith('atproto', 'access-result', {
				id: 'a1',
				result: 'declined'
			})
		);
		ask('a1');
		ask('replay');
		expect(t.last()).toEqual({ id: 'replay', result: 'deferred' });
		clock.mockReturnValue(15999);
		ask('too-soon');
		expect(t.last()).toEqual({ id: 'too-soon', result: 'deferred' });
		expect(prompt).toHaveBeenCalledOnce();
		prompt.mockRejectedValueOnce(new Error('private')).mockResolvedValueOnce('granted' as never);
		for (let i = 2; i <= 7; i++) {
			const id = `a${i}`;
			clock.mockReturnValue(10000 + (i - 1) * 6000);
			ask(id);
			await vi.waitFor(() =>
				expect(t.last()).toEqual({ id, result: i <= 3 || i === 7 ? 'deferred' : 'declined' })
			);
		}
		expect(prompt).toHaveBeenCalledTimes(6);
		expect((await t.request('putRecord', put, 'a8')).result).toBe('not-offered');
		expect(t.commit).not.toHaveBeenCalled();
	});
	it('requires a ready signed-out context, explicit exact declaration, one scope and a gesture gate', () => {
		const prompt = vi.fn(async () => 'declined' as const);
		const policy = {
			access: 'context' as const,
			account: undefined,
			signIn: { scope: repoScope, prompt }
		};
		const request = { id: 'a1', scopes: [repoScope] };
		for (const t of [
			run(policy, [], () => true),
			run({ ...policy, account }, undefined, () => true),
			run(policy)
		]) {
			t.send('ready');
			t.send('access-request', request);
		}
		const t = run(policy, undefined, () => true);
		t.send('access-request', request);
		t.send('ready');
		let id = 1;
		for (const scopes of [
			undefined,
			[],
			[null],
			repoScope,
			[spaceScope],
			[repoScope, repoScope],
			[repoScope, readScope]
		]) {
			t.send('access-request', { id: `a${++id}`, scopes });
			expect(t.last().result).toBe('not-offered');
		}
		t.send('access-request', { id: 'extra', scopes: [repoScope], returnUrl: '/' });
		expect(t.last().result).toBe('not-offered');
		t.send('access-request', { id: 'other', scopes: [repoScope + '&action=read'] });
		expect(t.last().result).toBe('not-declared');
		expect(prompt).not.toHaveBeenCalled();
	});
	it('cancels stalled sign-in on timeout, policy replacement and teardown', async () => {
		const timeout = new AbortController();
		const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
		const timer = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(timeout.signal);
		try {
			const prompt = vi.fn<(signal: AbortSignal) => Promise<never>>(() => new Promise(() => {}));
			const t = run(
				{ access: 'context', account: undefined, signIn: { scope: repoScope, prompt } },
				undefined,
				() => true
			);
			t.send('ready');
			const ask = (id: string) => t.send('access-request', { id, scopes: [repoScope] });
			ask('timeout');
			expect(timer).toHaveBeenCalledWith(120000);
			timeout.abort();
			await vi.waitFor(() => expect(t.last()).toEqual({ id: 'timeout', result: 'deferred' }));
			ask('after-timeout');
			expect(t.last()).toEqual({ id: 'after-timeout', result: 'deferred' });
			clock.mockReturnValue(6000);
			ask('replace');
			t.update(t.policy);
			expect(prompt.mock.calls[1][0].aborted).toBe(false);
			t.update({ ...t.policy });
			await vi.waitFor(() => expect(t.last()).toEqual({ id: 'replace', result: 'deferred' }));
			ask('after-replace');
			expect(t.last()).toEqual({ id: 'after-replace', result: 'deferred' });
			clock.mockReturnValue(12000);
			ask('stop');
			t.stop.abort();
			await new Promise((resolve) => setTimeout(resolve, 0));
			expect(prompt).toHaveBeenCalledTimes(3);
			for (const [signal] of prompt.mock.calls) expect(signal.aborted).toBe(true);
			expect(t.last().id).toBe('after-replace');
		} finally {
			timer.mockRestore();
		}
	});
	it('revokes a pending sign-in and refreshes grants when a policy mutates in place', async () => {
		const prompt = vi.fn<(signal: AbortSignal) => Promise<never>>(() => new Promise(() => {}));
		const signIn = { scope: repoScope, prompt };
		const t = run({ access: 'context', account: undefined, signIn }, undefined, () => true);
		t.send('ready');
		t.send('access-request', { id: 'a1', scopes: [repoScope] });
		signIn.scope = readScope;
		t.update(t.policy);
		expect(prompt.mock.calls[0][0].aborted).toBe(true);
		expect(t.last()).toMatchObject({
			rev: 2,
			describe: { scopes: { [repoScope]: 'not-offered', [readScope]: 'not-signed-in' } }
		});
		t.send('access-request', { id: 'a2', scopes: [repoScope] });
		expect(t.last().result).toBe('not-offered');
		t.policy.params.record = 'different';
		t.update(t.policy);
		expect(t.failure).toHaveBeenCalledOnce();
	});
	it('tracks nested context, adapter and access changes on the same policy', async () => {
		const counts = { going: 0 };
		const t = run({ params: { counts } });
		t.send('ready');
		counts.going++;
		t.update(t.policy);
		expect(t.last()).toMatchObject({ rev: 2, params: { counts: { going: 1 } } });
		t.policy.write!.describe = () => null;
		t.update(t.policy);
		expect(t.last().rev).toBe(3);
		t.policy.access = 'context';
		t.update(t.policy);
		expect(t.last()).toMatchObject({ rev: 4, scopes: [] });
		expect((await t.request('putRecord', put)).result).toBe('not-offered');
	});
	it('counts access requests toward the same 64 unique IDs as operations', async () => {
		const t = run();
		t.send('ready');
		for (let i = 0; i < 63; i++) t.send('access-request', { id: `access${i}` });
		t.send('access-request', { id: 'access0' });
		expect(t.sendProtocol).toHaveBeenCalledTimes(64);
		expect((await t.request('deleteRecord', target)).result).toBe('ready');
		expect((await t.request('deleteRecord', target)).result).toBe('not-offered');
		expect(t.commit).toHaveBeenCalledTimes(1);
	});
	it('refuses private context on a standard host even without a write adapter', () => {
		for (const params of [
			{ record: `${space}/${account}/${target.collection}/answer` },
			{ visibility: 'private' },
			{ value: { visibility: 'private' } },
			{ space }
		]) {
			expect(validPolicy({ network: 'standard', access: 'context', params }, 'standard')).toBe(
				false
			);
		}
	});
	it('reads only one declared record and filters adapter output', async () => {
		const t = run({ access: 'read' });
		t.send('ready');
		for (const args of [
			{ uri: uri + 'x' },
			{ uri, repo: author },
			{ ...target, repo: account },
			{ ...target, repo: author, space }
		])
			expect((await t.request('getRecord', args)).result).toBe('not-declared');
		expect(t.get).not.toHaveBeenCalled();
		expect((await t.request('getRecord', { ...target, repo: 'author' })).value).toEqual({
			uri,
			cid: 'version',
			value: put.record
		});
		expect((await t.request('getRecord', { uri, cid: 'other' })).result).toBe('failed');
		expect((await t.request('putRecord', put)).result).toBe('not-offered');
	});
	it('denies signed-out, undeclared, partial and wildcard writes', async () => {
		for (const t of [
			run({ account: undefined }),
			run({}, []),
			run({}, ['repo:*?' + actions]),
			run({}, [`repo:${target.collection}?action=create`]),
			run({}, [`repo:${target.collection}?action=update&action=create`])
		]) {
			t.send('ready');
			expect((await t.request('putRecord', put)).result).toBe('not-offered');
			expect(t.describe).not.toHaveBeenCalled();
		}
	});
	it('checks operation, key, space, JSON, validator and consent before committing; rejects replay', async () => {
		const t = run();
		t.send('ready');
		for (const args of [
			{ ...put, rkey: 'other' },
			{ ...put, space },
			{ ...put, collection: 'app.example.other' },
			{ ...put, repo: author },
			{ ...put, swapRecord: null },
			{ ...put, record: { ...put.record, image: new Blob() } },
			{ ...put, record: { $type: 'other' } }
		])
			expect((await t.request('putRecord', args)).result).not.toBe('ready');
		t.describe.mockReturnValueOnce(null);
		expect((await t.request('putRecord', put)).result).toBe('invalid');
		expect(t.confirm).not.toHaveBeenCalled();
		t.confirm.mockResolvedValueOnce(false);
		expect((await t.request('deleteRecord', target)).result).toBe('declined');
		expect(t.commit).not.toHaveBeenCalled();
		expect((await t.request('putRecord', put, 'same')).value).toEqual({
			uri: `at://${account}/${target.collection}/answer`,
			cid: 'new'
		});
		await t.request('putRecord', put, 'same');
		expect(t.commit).toHaveBeenCalledTimes(1);
	});
	it('revalidates structured confirmations by value, even if the host mutates the original', async () => {
		const details = {
			title: 'Are you going?',
			subject: 'Party',
			message: '',
			confirmLabel: 'I’m going',
			cancelLabel: 'Not now',
			accountHandle: 'flo-bit.dev'
		};
		const t = run();
		t.send('ready');
		t.describe.mockImplementation(() => ({ ...details }));
		expect((await t.request('putRecord', put)).result).toBe('ready');
		for (const key of Object.keys(details) as (keyof typeof details)[]) {
			const mutable = { ...details };
			const next = run();
			next.send('ready');
			next.describe.mockReturnValue(mutable);
			next.confirm.mockImplementationOnce(async () => {
				mutable[key] += 'x';
				return true;
			});
			expect((await next.request('putRecord', put)).result).toBe('invalid');
			expect(next.commit).not.toHaveBeenCalled();
		}
		t.describe.mockReturnValue({ ...details, confirmLabel: ' ' });
		expect((await t.request('putRecord', put)).result).toBe('invalid');
		expect(t.confirm).toHaveBeenCalledTimes(1);
	});
	it('binds only the exact private Space, never the public repo or another Space', async () => {
		const commit = vi.fn(async () => {});
		const t = run({
			network: 'none',
			params: { space },
			read: undefined,
			write: { ...target, space, commit, describe: () => 'Remove?' }
		});
		expect(validPolicy(t.policy, 'standard')).toBe(false);
		expect(validPolicy({ ...t.policy, network: 'standard' }, 'standard')).toBe(false);
		expect(validPolicy({ ...t.policy, params: {} }, 'none')).toBe(false);
		t.send('ready');
		expect(t.last().spaces).toEqual({ [spaceScope]: space });
		expect(t.last().scopes).toEqual([spaceScope]);
		for (const args of [target, { ...target, space: space + 'x' }])
			expect((await t.request('deleteRecord', args)).result).toBe('not-declared');
		expect((await t.request('deleteRecord', { ...target, space })).result).toBe('ready');
		expect(commit).toHaveBeenCalledTimes(1);
	});
	it('reports the committed ref even when the app refreshes the same context during save', async () => {
		const t = run();
		t.send('ready');
		t.commit.mockImplementationOnce(async () => {
			t.update({ ...t.policy, params: { record: uri, rsvp: 'going' } });
			return {
				uri: `at://${account}/${target.collection}/answer`,
				cid: 'saved',
				secret: 'private'
			};
		});
		expect(await t.request('putRecord', put)).toMatchObject({
			result: 'ready',
			value: { cid: 'saved' }
		});
	});
	it('revokes pending confirmation on context change and never sends after stop', async () => {
		const t = run();
		t.send('ready');
		const pending = Promise.withResolvers<boolean>();
		t.confirm.mockReturnValueOnce(pending.promise);
		const result = t.request('putRecord', put);
		t.update({ ...t.policy, access: 'context' });
		t.stop.abort();
		const sent = t.sendProtocol.mock.calls.length;
		pending.resolve(true);
		await result;
		t.send('ready');
		expect(t.commit).not.toHaveBeenCalled();
		expect(t.sendProtocol).toHaveBeenCalledTimes(sent);
	});
});

it('uses standard DASL without probing a custom endpoint and requires independent isolation for none', async () => {
	const domain = 'load.atmotiles.party';
	const fetch = vi.fn();
	vi.stubGlobal('fetch', fetch);
	vi.stubGlobal('location', { origin: 'https://load.app.example' });
	await checkTileNetwork(domain, 'standard');
	for (const invalid of [
		undefined,
		'',
		'http://' + domain,
		'load.app.example',
		domain + '/path',
		'user@' + domain
	])
		await expect(checkTileNetwork(invalid, 'standard')).rejects.toThrow();
	await expect(checkTileNetwork(domain, 'none')).rejects.toThrow();
	await expect(checkTileNetwork(domain, 'none', async () => false)).rejects.toThrow();
	const verify = vi.fn(async () => true);
	await checkTileNetwork(domain, 'none', verify);
	expect(verify).toHaveBeenCalledWith(`https://${domain}`);
	const pointer = parseTilePointer(`at://${author}/ing.dasl.masl/demo`)!;
	await expect(createTileHost({ network: 'standard' }).load(pointer)).rejects.toMatchObject({
		code: 'isolation'
	});
	await expect(
		createTileHost({ network: 'none', loadDomain: domain }).load(pointer)
	).rejects.toMatchObject({ code: 'isolation' });
	expect(fetch).not.toHaveBeenCalled();
});
