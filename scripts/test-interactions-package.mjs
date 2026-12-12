import assert from 'node:assert/strict';
import test from 'node:test';
import { ArticleGraph, publicationUri } from '@atmo-dev/kit/articles-data';
import { ViewerReviewLikes } from '@atmo-dev/kit/watch-data';
import { createStarWriter, starRepo } from '@atmo-dev/kit/tangled-data';

test('Grain imports and reads without Intl.Segmenter but cannot post until it is available', async () => {
	const original = Intl.Segmenter;
	try {
		Intl.Segmenter = undefined;
		const { parseGrainLink, validGrainComment, GrainActions } = await import('@atmo-dev/kit/grain');
		const did = 'did:plc:abcdefghijklmnopqrstuvwx';
		const uri = `at://${did}/social.grain.gallery/abc`;
		assert.equal(parseGrainLink(uri).atUri, uri);
		assert.equal(validGrainComment('hello'), false);
		const gallery = new GrainActions(uri, {
			did,
			current: () => true,
			summary: async () => ({ uri }),
			thread: async () => ({ comments: [] }),
			create: () => assert.fail('Unexpected write')
		});
		await gallery.comments();
		assert.equal(await gallery.comment('hello'), false);
	} finally {
		Intl.Segmenter = original;
	}
});

test('viewer actions run through built public data exports without Svelte, a DOM or a network', async () => {
	const { GrainActions, validGrainComment, batchGrainSummaries } =
		await import('@atmo-dev/kit/grain');
	const did = 'did:plc:reader';
	const io = {
		did,
		current: () => true,
		list: async () => ({ records: [] }),
		create: async ({ collection }) => ({ uri: `at://${did}/${collection}/key`, cid: 'revision' })
	};
	const graph = new ArticleGraph('publication', io);
	const uri = publicationUri(did, 'test');
	await graph.set(uri, true);
	assert.equal(graph.has(uri), true);
	const gallery = new GrainActions(`at://${did}/social.grain.gallery/test`, {
		...io,
		summary: batchGrainSummaries(async (uris) => uris.map((uri) => ({ uri })))
	});
	await gallery.load();
	assert.equal(gallery.ready, true);
	assert.equal(validGrainComment('hello'), true);
	const likes = new ViewerReviewLikes(io);
	await likes.load();
	assert.equal(
		likes.available({ uri: `at://${did}/social.popfeed.feed.review/test`, author: { did } }),
		true
	);
	assert.equal(await starRepo(createStarWriter(io), did), `at://${did}/org.tangled.feed.star/key`);
});
