import { describe, expect, it, vi } from 'vitest';
import {
	ArticleGraph,
	RECOMMEND_COLLECTION,
	SUBSCRIPTION_COLLECTION,
	publicationUri,
	documentUri
} from '../lib/articles-data.js';
import {
	ViewerReviewLikes,
	REVIEW_LIKE_COLLECTION,
	type ReviewCardModel
} from '../lib/watch-data.js';
import {
	createStarWriter,
	starRecord,
	starRepo,
	unstarRepo,
	STAR_COLLECTION
} from '../lib/tangled-data.js';

const did = 'did:plc:reader';
const author = 'did:plc:author';
const target = publicationUri(author, 'one');
const other = publicationUri(author, 'two');
const entry = (rkey: string, publication = target) => ({
	uri: `at://${did}/${SUBSCRIPTION_COLLECTION}/${rkey}`,
	cid: `cid-${rkey}`,
	value: { publication }
});
function viewer() {
	return {
		did,
		current: vi.fn(() => true),
		list: vi.fn().mockResolvedValue({ records: [] }),
		get: vi.fn(),
		create: vi.fn(),
		delete: vi.fn()
	};
}

describe('Standard.site graph', () => {
	it('shares reads, keeps the displayed intent and guards even a just-created recommendation', async () => {
		const io = viewer();
		const graph = new ArticleGraph('document', io);
		const document = documentUri(author, 'one');
		const made = { uri: `at://${did}/${RECOMMEND_COLLECTION}/a`, cid: 'revision' };
		io.create.mockResolvedValue(made);
		await Promise.all([graph.load(), graph.set(document, true), graph.set(document, true)]);
		expect(io.list).toHaveBeenCalledTimes(1);
		expect(io.create).toHaveBeenCalledExactlyOnceWith({
			repo: did,
			collection: RECOMMEND_COLLECTION,
			record: { $type: RECOMMEND_COLLECTION, document, createdAt: expect.any(String) }
		});
		await graph.set(document, false);
		expect(io.delete).toHaveBeenCalledExactlyOnceWith({
			repo: did,
			collection: RECOMMEND_COLLECTION,
			rkey: 'a',
			swapRecord: made.cid
		});
	});
	it('rolls back a lost reply and re-reads before trying again', async () => {
		const io = viewer();
		const graph = new ArticleGraph('publication', io);
		await graph.load();
		io.create.mockRejectedValue(new Error('offline'));
		const write = graph.set(target, true);
		expect(graph.has(target)).toBe(true);
		await expect(write).rejects.toThrow('offline');
		expect(graph.has(target)).toBe(false);
		io.list.mockResolvedValue({ records: [entry('saved')] });
		await graph.set(target, true);
		expect(io.create).toHaveBeenCalledTimes(1);
		expect(graph.subjects).toEqual([target]);
	});
	it('waits for other writes before reconciling partial undo; retries only surviving matches', async () => {
		const io = viewer();
		const graph = new ArticleGraph('publication', io);
		io.list
			.mockResolvedValueOnce({ records: [entry('a'), entry('b'), entry('c')] })
			.mockResolvedValue({ records: [entry('b', other), { ...entry('c'), cid: 'fresh' }] });
		await graph.load();
		const deferred = Promise.withResolvers<unknown>();
		io.create.mockReturnValue(deferred.promise);
		const pending = graph.set(other, true);
		io.delete.mockResolvedValueOnce({}).mockRejectedValueOnce({ error: 'InvalidSwap' });
		await expect(graph.set(target, false)).rejects.toMatchObject({ error: 'InvalidSwap' });
		expect(io.list).toHaveBeenCalledTimes(1);
		deferred.resolve(entry('b', other));
		await pending;
		expect(io.list).toHaveBeenCalledTimes(2);
		expect(io.delete).toHaveBeenCalledTimes(2);
		expect(graph.subjects).toEqual([other, target]);
		await graph.set(target, false);
		expect(io.delete).toHaveBeenLastCalledWith(
			expect.objectContaining({ rkey: 'c', swapRecord: 'fresh' })
		);
	});
	it('refuses repurposed keys and missing revisions even if reconciliation fails', async () => {
		const io = viewer();
		const graph = new ArticleGraph('publication', io);
		io.list
			.mockResolvedValueOnce({ records: [{ ...entry('a'), cid: undefined }] })
			.mockRejectedValue(new Error('offline'));
		io.get.mockResolvedValue(entry('a', other));
		await expect(graph.set(target, false)).rejects.toMatchObject({ error: 'InvalidSwap' });
		expect(graph.loaded).toBe(false);
		await expect(graph.set(target, false)).rejects.toThrow('offline');
		io.list.mockResolvedValue({ records: [{ ...entry('a'), cid: undefined }] });
		io.get.mockResolvedValueOnce({ ...entry('a'), cid: undefined }).mockResolvedValue(entry('a'));
		await expect(graph.set(target, false)).rejects.toThrow('CID');
		expect(io.delete).not.toHaveBeenCalled();
		await graph.set(target, false);
		expect(io.delete).toHaveBeenCalledWith(expect.objectContaining({ swapRecord: 'cid-a' }));
	});
	it('rejects foreign records and malformed targets, and stops between duplicate deletes on logout', async () => {
		const io = viewer();
		const graph = new ArticleGraph('publication', io);
		await expect(graph.set(documentUri(author, 'a'), true)).rejects.toThrow();
		io.list
			.mockResolvedValueOnce({
				records: [{ ...entry('a'), uri: entry('a').uri.replace(did, author) }]
			})
			.mockResolvedValue({ records: [entry('a'), entry('b')] });
		await expect(graph.load()).rejects.toThrow();
		io.delete.mockImplementation(() => io.current.mockReturnValue(false));
		await expect(graph.set(target, false)).rejects.toThrow('Account changed');
		expect(io.delete).toHaveBeenCalledTimes(1);
		expect(graph.subjects).toEqual([]);
	});
});

const review = {
	uri: `at://${author}/social.popfeed.feed.review/test`,
	author: { did: author },
	likeCount: 2
} as ReviewCardModel;
const liked = {
	uri: `at://${did}/${REVIEW_LIKE_COLLECTION}/one`,
	cid: 'revision',
	value: { $type: REVIEW_LIKE_COLLECTION, subjectUri: review.uri }
};
describe('viewer review likes', () => {
	it('shares paged reads; recognizes optional subjectType and deletes only the matched CID', async () => {
		const io = viewer();
		const likes = new ViewerReviewLikes(io);
		io.list
			.mockResolvedValueOnce({ records: [], cursor: 'next' })
			.mockResolvedValue({ records: [liked] });
		await Promise.all([likes.load(), likes.load()]);
		expect(io.list).toHaveBeenCalledTimes(2);
		expect(await likes.like(review)).toEqual({ created: false, uri: liked.uri });
		await expect(likes.unlike(review, liked.uri + 'x')).rejects.toThrow();
		expect(io.delete).not.toHaveBeenCalled();
		io.delete.mockRejectedValueOnce(new Error('InvalidSwap'));
		await expect(likes.unlike(review, liked.uri)).rejects.toThrow('InvalidSwap');
		expect(likes.view(review).viewerLikeUri).toBe(liked.uri);
		await likes.unlike(review, liked.uri);
		expect(io.delete).toHaveBeenLastCalledWith({
			repo: did,
			collection: REVIEW_LIKE_COLLECTION,
			rkey: 'one',
			swapRecord: 'revision'
		});
		expect(likes.view(review)).toMatchObject({ viewerLikeUri: null, likeCount: 1 });
	});
	it('shares writes and retry keys across cards; ignores stale counts and viewer fields', async () => {
		const io = viewer();
		const likes = new ViewerReviewLikes(io);
		await likes.load();
		io.create.mockRejectedValueOnce(new Error('offline')).mockImplementation(({ rkey }) => ({
			...liked,
			uri: `at://${did}/${REVIEW_LIKE_COLLECTION}/${rkey}`
		}));
		await expect(likes.like(review)).rejects.toThrow('offline');
		const [a, b] = await Promise.all([likes.like(review), likes.like(review)]);
		expect(a).toEqual(b);
		expect(io.create).toHaveBeenCalledTimes(2);
		expect(io.create.mock.calls[0][0].rkey).toBe(io.create.mock.calls[1][0].rkey);
		expect(likes.view({ ...review, likeCount: 12, viewerLikeUri: 'wrong' })).toMatchObject({
			viewerLikeUri: a.uri,
			likeCount: 3
		});
		await likes.unlike(review, a.uri);
		expect(likes.view(review).likeCount).toBe(2);
	});
	it('refuses stale writes even on same-DID relogin', async () => {
		const io = viewer();
		const likes = new ViewerReviewLikes(io);
		await likes.load();
		io.create.mockImplementation(({ rkey }) => ({
			...liked,
			uri: `at://${did}/${REVIEW_LIKE_COLLECTION}/${rkey}`
		}));
		const write = likes.like(review);
		io.current.mockReturnValue(false);
		await expect(write).rejects.toThrow('Account changed');
		expect(likes.available(review)).toBe(false);
		expect(new ViewerReviewLikes(viewer()).view(review).viewerLikeUri).toBeNull();
	});
	it('keeps duplicates, foreign likes and mismatched authors read-only', async () => {
		for (const uri of [liked.uri + 'x', liked.uri.replace(did, author)]) {
			const io = viewer();
			const likes = new ViewerReviewLikes(io);
			io.list.mockResolvedValue({ records: [liked, { ...liked, uri }] });
			await likes.load();
			expect(likes.available(review)).toBe(false);
			await expect(likes.unlike(review, liked.uri)).rejects.toThrow();
			expect(io.delete).not.toHaveBeenCalled();
		}
		const likes = new ViewerReviewLikes(viewer());
		await likes.load();
		expect(likes.available({ ...review, uri: review.uri.replace(author, did) })).toBe(false);
	});
});

it('never treats a truncated graph or like scan as absence', async () => {
	const io = viewer();
	io.list.mockResolvedValue({ records: [], cursor: 'more' });
	await expect(new ArticleGraph('publication', io).set(target, true)).rejects.toThrow('Too many');
	const likes = new ViewerReviewLikes(io);
	await expect(likes.load()).rejects.toThrow('Too many');
	await expect(likes.like(review)).rejects.toThrow();
	expect(io.list).toHaveBeenCalledTimes(20);
	expect(io.create).not.toHaveBeenCalled();
});

it('scopes Tangled writes to the viewer, collection, current repository subject and revision', async () => {
	const io = viewer();
	const writer = createStarWriter(io);
	const uri = `at://${did}/${STAR_COLLECTION}/star`;
	io.create.mockResolvedValue({ uri });
	expect(await starRepo(writer, author)).toBe(uri);
	await expect(writer.create('app.bsky.feed.post', starRecord(author))).rejects.toThrow();
	await expect(writer.delete(uri.replace(did, author))).rejects.toThrow();
	expect(io.get).not.toHaveBeenCalled();
	io.get.mockResolvedValue({ uri, cid: 'cid', value: starRecord(author) });
	await expect(unstarRepo(writer, uri, did)).rejects.toThrow();
	expect(io.delete).not.toHaveBeenCalled();
	await unstarRepo(writer, uri, author);
	expect(io.delete).toHaveBeenCalledExactlyOnceWith({
		repo: did,
		collection: STAR_COLLECTION,
		rkey: 'star',
		swapRecord: 'cid'
	});
	const pending = unstarRepo(writer, uri, author);
	io.current.mockReturnValue(false);
	await expect(pending).rejects.toThrow('Account changed');
	await expect(starRepo(writer, author)).rejects.toThrow('Account changed');
	expect(io.delete).toHaveBeenCalledTimes(1);
	expect(io.create).toHaveBeenCalledTimes(1);
});
