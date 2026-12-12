import { afterEach, expect, it, vi } from 'vitest';
import { GrainActions, batchGrainSummaries, validGrainComment } from '../lib/grain.js';

const did = 'did:plc:reader';
const other = 'did:plc:author';
const uri = `at://${other}/social.grain.gallery/one`;
const favorite = `at://${did}/social.grain.favorite/fav`;
const summary = (fav?: string) => ({ uri, viewer: { fav }, favCount: 3 });
const row = (text: string, author = other) => ({
	uri: `at://${author}/social.grain.comment/${text}`,
	text,
	createdAt: new Date().toISOString(),
	author: { did: author }
});
function setup() {
	const io = {
		did,
		current: vi.fn(() => true),
		summary: vi.fn().mockResolvedValue(summary()),
		get: vi.fn(),
		delete: vi.fn(),
		create: vi
			.fn()
			.mockImplementation(({ collection, rkey }) => ({ uri: `at://${did}/${collection}/${rkey}` })),
		profiles: vi.fn().mockResolvedValue([{ did }, { did: other }]),
		self: () => ({ did }),
		thread: vi.fn().mockResolvedValue({ comments: [], totalCount: 0 }),
		summaryMs: 120_000,
		threadMs: 30_000,
		localCommentMs: 120_000
	};
	const actions = new GrainActions(uri, io);
	return { actions, io, texts: () => actions.visibleComments(() => true).map((row) => row.text) };
}
afterEach(() => {
	vi.useRealTimers();
});
it('batches at most 25 galleries per read and matches by URI', async () => {
	const read = vi.fn(async (uris: string[]) => uris.map((uri) => ({ uri })).reverse());
	const load = batchGrainSummaries(read);
	const uris = Array.from({ length: 26 }, (_, i) => uri + i);
	expect(await Promise.all(uris.map(load))).toEqual(uris.map((uri) => ({ uri })));
	expect(read.mock.calls.map(([batch]) => batch.length)).toEqual([25, 1]);
});
it('does not undo a pre-existing favorite on pending retry', async () => {
	const { io, actions } = setup();
	const pending = Promise.withResolvers<unknown>();
	io.summary.mockRejectedValueOnce(new Error('offline')).mockReturnValueOnce(pending.promise);
	await expect(actions.load()).rejects.toThrow();
	expect(actions.summaryFailed).toBe(true);
	const retry = actions.load();
	const like = actions.setFavorite(true);
	pending.resolve(summary(favorite));
	await Promise.all([retry, like]);
	expect(actions.favorite).toBe(favorite);
	expect(actions.likes).toBe(3);
	expect(io.summary).toHaveBeenCalledTimes(2);
	expect(io.delete).not.toHaveBeenCalled();
	expect(io.create).not.toHaveBeenCalled();
});
it.each([true, false])('keeps intent (%s) across a stale summary', async (wanted) => {
	vi.useFakeTimers({ toFake: ['Date'] });
	const { io, actions } = setup();
	io.summary
		.mockResolvedValueOnce(summary(wanted ? undefined : favorite))
		.mockResolvedValueOnce(summary(wanted ? favorite : undefined));
	await actions.load();
	vi.setSystemTime(Date.now() + 121_000);
	await actions.setFavorite(wanted);
	expect(!!actions.favorite).toBe(wanted);
	expect(actions.likes).toBe(3);
	expect(io.delete).not.toHaveBeenCalled();
	expect(io.create).not.toHaveBeenCalled();
});
it('rolls back denial and only deletes a matching favorite under its exact CID', async () => {
	const { io, actions } = setup();
	io.summary.mockResolvedValue(summary(favorite));
	io.get
		.mockResolvedValueOnce({ uri: favorite, cid: 'a', value: { subject: uri + 'x' } })
		.mockResolvedValue({ uri: favorite, cid: 'b', value: { subject: uri } });
	await expect(actions.setFavorite(false)).rejects.toThrow();
	expect(io.delete).not.toHaveBeenCalled();
	io.delete.mockRejectedValueOnce(new Error('denied'));
	await expect(actions.setFavorite(false)).rejects.toThrow('denied');
	expect(actions.favorite).toBe(favorite);
	expect(actions.likes).toBe(3);
	await actions.setFavorite(false);
	expect(io.delete).toHaveBeenLastCalledWith({
		repo: did,
		collection: 'social.grain.favorite',
		rkey: 'fav',
		swapRecord: 'b'
	});
	expect(actions.likes).toBe(2);
});
it('refuses private or missing summaries, foreign favorites and stale account reads', async () => {
	const { io, actions } = setup();
	for (const view of [
		undefined,
		{ uri, privateSpace: 'private' },
		summary(favorite.replace(did, other))
	]) {
		io.summary.mockResolvedValueOnce(view);
		await expect(actions.setFavorite(true)).rejects.toThrow();
	}
	const pending = actions.setFavorite(true);
	io.current.mockReturnValue(false);
	await expect(pending).rejects.toThrow('Account changed');
	expect(io.create).not.toHaveBeenCalled();
	expect(io.delete).not.toHaveBeenCalled();
});
it('replaces deleted and muted rows, rechecks live policy and restarts pagination after failure', async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	const { io, actions, texts } = setup();
	io.thread
		.mockResolvedValueOnce({ comments: [row('deleted'), row('muted')], cursor: 'old' })
		.mockResolvedValueOnce({ comments: [row('later')] })
		.mockRejectedValueOnce(new Error('offline'))
		.mockResolvedValueOnce({
			comments: [{ ...row('muted'), muted: true }, row('new'), { ...row('private'), space: 's' }],
			cursor: 'fresh'
		})
		.mockResolvedValueOnce({ comments: [row('next')] });
	await actions.comments();
	await actions.comments(true);
	await actions.comments();
	expect(texts()).toEqual(['deleted', 'muted', 'later']);
	expect(actions.visibleComments(() => false)).toEqual([]);
	vi.setSystemTime(Date.now() + 31_000);
	await expect(actions.comments()).rejects.toThrow('offline');
	expect(texts()).toEqual([]);
	expect(await actions.comment('no')).toBe(false);
	await actions.comments();
	expect(texts()).toEqual(['new']);
	await actions.comments(true);
	expect(io.thread.mock.calls[4][0].cursor).toBe('fresh');
	expect(texts()).toEqual(['new', 'next']);
});
it('reuses comment keys, protects unindexed posts and retires a muted echo', async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	const { actions, io, texts } = setup();
	await actions.comments();
	io.create.mockRejectedValueOnce(new Error('lost'));
	const posting = actions.comment(' hey ');
	expect(actions.count).toBe(1);
	await actions.comments();
	expect(await actions.comment('hey')).toBe(false);
	await expect(posting).rejects.toThrow('lost');
	expect(actions.count).toBe(0);
	expect(await actions.comment('hey')).toBe(true);
	const { rkey } = io.create.mock.calls[0][0];
	expect(io.create.mock.calls[1][0]).toMatchObject({
		rkey,
		record: { text: 'hey', subject: uri, $type: 'social.grain.comment' }
	});
	vi.setSystemTime(Date.now() + 31_000);
	await actions.comments();
	expect(texts()).toEqual(['hey']);
	expect(actions.count).toBe(1);
	io.thread.mockResolvedValueOnce({
		comments: [{ ...row(rkey, did), muted: true }],
		totalCount: 0
	});
	vi.setSystemTime(Date.now() + 31_000);
	await actions.comments();
	expect(texts()).toEqual([]);
	expect(actions.count).toBe(0);
});
it('respects grapheme and UTF-8 limits', () => {
	expect(validGrainComment('  ')).toBe(false);
	expect(validGrainComment('💛'.repeat(300))).toBe(true);
	expect(validGrainComment('💛'.repeat(301))).toBe(false);
	expect(validGrainComment('👩‍💻'.repeat(300))).toBe(false);
});
