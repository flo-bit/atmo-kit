import { describe, expect, it } from 'vitest';
import {
	activityUrl,
	blueskyPostPreview,
	blueskyProfilePreview,
	blueskyStatus,
	decodeStatusId,
	encodeStatusId,
	normalizePreview,
	renderPreviewHead,
	rewritePreviewHead
} from '../lib/og.js';

const origin = 'https://app.example';
const cdn = 'https://cdn.example';
const site = { origin, siteName: 'Example', imageOrigins: [cdn] };
const did = 'did:plc:abcdefghijklmnopqrstuvwx';
const author = { did, handle: 'user.example', displayName: 'A & B', avatar: `${cdn}/avatar` };
const uri = `at://${did}/app.bsky.feed.post/abc`;
const record = {
	$type: 'app.bsky.feed.post',
	text: 'Hi <script>',
	createdAt: '2026-03-01T22:00:00+02:00'
};
const images = {
	$type: 'app.bsky.embed.images#view',
	images: [1, 2, 3, 4].map((n) => ({ fullsize: `${cdn}/${n}`, alt: `Photo ${n}` }))
};
const quote = {
	$type: 'app.bsky.embed.record#viewRecord',
	uri: `${uri}2`,
	author,
	value: { ...record, text: 'Quoted <img>' },
	embeds: [images]
};
const quoted = (data = {}) => ({
	$type: 'app.bsky.embed.record#view',
	record: { ...quote, ...data }
});
const thread = (data = {}) => ({
	thread: { $type: 'app.bsky.feed.defs#threadViewPost', post: { author, uri, record, ...data } }
});
const preview = {
	title: '</title><script>"',
	url: `${origin}/a?b=1&c=2`,
	description: 'foo\n   bar',
	image: {
		url: `${cdn}/1`,
		width: 1200,
		height: 630,
		alt: '" onload="alert(1)',
		type: 'image/png' as const
	},
	large: true
};

describe('static preview heads', () => {
	it('replaces all fallbacks exactly once, preserving unrelated markup and raw text', () => {
		const preserved = `<meta charset=utf-8><!-- <title>ignore</title> --><script>const s = '</head><meta property="og:image">'</script><link rel="alternate" type="application/rss+xml">`;
		const shell = `<html><HEAD>${preserved}<TITLE>old</TITLE><title>old</title><meta name='Description' content='old'><meta content="old >" PROPERTY=OG:image:width><meta name="twitter:image" content="old"><link href="old" rel=canonical><link rel=alternate type="application/activity+json" href="old"></HEAD><body><title>body</title></body></html>`;
		const out = rewritePreviewHead(shell, preview, site);
		expect(out).toBe(
			`<html><HEAD>${preserved}${renderPreviewHead(preview, site)}</HEAD><body><title>body</title></body></html>`
		);
		expect(out).toContain('&lt;/title&gt;&lt;script&gt;&quot;');
		expect(out).toContain('b=1&amp;c=2');
		expect(out).toContain('twitter:image:alt" content="&quot; onload=&quot;');
		expect(out).toContain('og:image:width" content="1200');
		expect(out).toContain('og:image:type" content="image/png');
		expect(out).toContain('summary_large_image');
		expect(rewritePreviewHead(out, preview, site)).toBe(out);
		const compact = rewritePreviewHead(out, { ...preview, image: undefined }, site);
		expect(compact).not.toContain('twitter:image');
		expect(compact).not.toContain('og:image:');
		expect(rewritePreviewHead(shell, undefined, site)).toBe(shell);
	});
	it('bounds Unicode fields and strips controls', () => {
		const p = normalizePreview(
			{
				...preview,
				title: '😀'.repeat(1000),
				description: 'a\u202eb\t c',
				image: { ...preview.image, width: -1 }
			},
			site
		)!;
		expect(p.title).toBe('😀'.repeat(160));
		expect(p.description).toBe('a b c');
		expect(p.image?.height).toBeUndefined();
	});
	it.each([
		'javascript:alert(1)',
		'http://app.example',
		'https://app.example.evil.test',
		'https://app.example@evil.test',
		'https://x@app.example',
		'//app.example',
		'https://app.example/"a',
		'https://app.example:8443',
		'https://cdn.example@127.0.0.1'
	])('rejects %s', (url) => {
		expect(normalizePreview({ ...preview, url }, site)).toBeUndefined();
		expect(normalizePreview({ ...preview, image: { url } }, site)?.image).toBeUndefined();
	});
});

describe('public Bluesky data', () => {
	it('uses a DID canonical, profile banner or avatar, or an app-owned card', () => {
		const profile = { ...author, description: 'Bio', banner: `${cdn}/banner` };
		expect(blueskyProfilePreview(profile, site)).toMatchObject({
			title: 'A & B (@user.example)',
			description: 'Bio',
			url: `${origin}/profile/${did}`,
			large: true,
			image: { url: profile.banner }
		});
		expect(blueskyProfilePreview(author, site)).toMatchObject({
			large: false,
			image: { url: author.avatar }
		});
		expect(blueskyProfilePreview(profile, site, preview.image)?.image).toEqual(preview.image);
		expect(blueskyPostPreview(thread(), site)).toMatchObject({
			description: record.text,
			url: `${origin}/profile/${did}/post/abc`,
			large: false,
			image: { url: author.avatar }
		});
	});
	it.each([
		images,
		{ $type: 'app.bsky.embed.video#view', thumbnail: `${cdn}/1` },
		{
			$type: 'app.bsky.embed.external#view',
			external: { thumb: `${cdn}/1`, uri: 'javascript:evil' }
		}
	])('only uses direct media or recordWithMedia.media', (media) => {
		for (const embed of [
			media,
			{ $type: 'app.bsky.embed.recordWithMedia#view', record: quoted(), media }
		]) {
			expect(blueskyPostPreview(thread({ embed }), site)).toMatchObject({
				large: true,
				image: { url: `${cdn}/1` }
			});
		}
		expect(blueskyPostPreview(thread({ embed: quoted() }), site)?.image?.url).toBe(author.avatar);
	});
	it.each([
		{ hidden: true },
		{ deleted: true },
		{ error: 'oops' },
		{ viewer: { blockedBy: true } },
		{ labels: [{ val: '!no-unauthenticated' }] },
		{ labels: [{ val: '!hide' }] },
		{ labels: [{ val: 'porn' }] },
		{ labels: [{ val: '!warn' }] },
		{ labels: [{ val: 'custom' }] },
		{ did: 'did:plc:fake' },
		{ handle: 'handle.invalid' }
	])('drops restricted or malformed accounts %o', (flags) => {
		const user = { ...author, ...flags };
		expect(blueskyProfilePreview(user, site)).toBeUndefined();
		expect(blueskyPostPreview(thread({ author: user }), site)).toBeUndefined();
		expect(blueskyStatus(thread({ embed: quoted({ author: user }) }), site)?.content).not.toContain(
			'Quoted'
		);
	});
	it.each([
		{ labels: { values: [{ val: 'nudity' }] } },
		{ facets: [{ features: [{ $type: 'social.parfait.richtext.facet#spoiler' }] }] },
		{ text: '||secret||' },
		{ sensitive: true },
		{ contentWarning: 'CW' }
	])('does not disclose protected posts or quotes %o', (flags) => {
		const value = { ...record, ...flags };
		const data = thread({ record: value });
		expect(blueskyPostPreview(data, site)).toBeUndefined();
		expect(activityUrl(data, site)).toBeUndefined();
		expect(blueskyStatus(data, site)).toBeUndefined();
		expect(blueskyStatus(thread({ embed: quoted({ value }) }), site)?.content).not.toContain(
			'blockquote'
		);
	});
	it('fails closed on unavailable data, policy, identity mismatch and sensitive media', () => {
		for (const data of [
			null,
			{ error: 'NotFound' },
			{ thread: { ...thread().thread, $type: 'app.bsky.feed.defs#blockedPost' } },
			thread({ uri: uri.replace(did, 'did:web:else.example') }),
			thread({ embed: { ...images, images: [{ sensitive: true }] } })
		])
			expect(blueskyPostPreview(data, site)).toBeUndefined();
		expect(blueskyPostPreview(thread(), { ...site, visible: () => false })).toBeUndefined();
	});
});

describe('public embed and visibility policy', () => {
	const wrapped = (media: unknown) => ({
		$type: 'app.bsky.embed.recordWithMedia#view',
		media,
		record: quoted()
	});
	const gallery = {
		$type: 'app.bsky.embed.gallery#view',
		items: Array.from({ length: 20 }, (_, i) => ({
			$type: 'app.bsky.embed.gallery#viewImage',
			fullsize: `${cdn}/large/${i}`,
			thumbnail: `${cdn}/small/${i}`,
			alt: `Item ${i}`
		}))
	};
	it('omits direct and wrapped restricted quote media without suppressing the main post', () => {
		const external = {
			$type: 'app.bsky.embed.external#view',
			external: { labels: [{ val: '!hide' }], thumb: `${cdn}/link` }
		};
		for (const embed of [
			external,
			wrapped(external),
			wrapped({ ...images, sensitive: true }),
			{ ...wrapped(images), hidden: true }
		]) {
			const data = thread({ embed: quoted({ embeds: [embed] }) });
			const status = blueskyStatus(data, site)!;
			expect(status.content).toContain('Hi &lt;script&gt;');
			expect(status.content).not.toContain('blockquote');
			expect(status.media_attachments).toEqual([]);
			expect(blueskyPostPreview(data, site)?.image?.url).toBe(author.avatar);
		}
		expect(
			blueskyStatus(thread({ embed: quoted({ embeds: [wrapped(images)] }) }), site)?.content
		).toContain('Quoted');
	});
	it('uses only trusted viewImage URLs and at most four gallery attachments', () => {
		const items = gallery.items.slice();
		items[0] = { ...items[0], $type: 'app.bsky.embed.gallery#image' };
		items[1] = { ...items[1], fullsize: 'https://other.example/file' };
		for (const embed of [{ ...gallery, items }, wrapped({ ...gallery, items })]) {
			const data = thread({ embed });
			expect(blueskyPostPreview(data, site)).toMatchObject({
				large: true,
				image: { url: `${cdn}/small/1`, alt: 'Item 1' }
			});
			const attachments = blueskyStatus(data, site)!.media_attachments;
			expect(attachments.map((item) => item.description)).toEqual([
				'Item 1',
				'Item 2',
				'Item 3',
				'Item 4'
			]);
			expect(attachments[1]).toMatchObject({
				url: `${cdn}/large/2`,
				preview_url: `${cdn}/small/2`
			});
		}
	});
	it('rejects oversized galleries and restrictions beyond displayed images, including quotes', () => {
		for (const items of [
			[...gallery.items, gallery.items[0]],
			[...gallery.items.slice(0, 19), { ...gallery.items[19], labels: [{ val: '!warn' }] }]
		]) {
			const embed = wrapped({ ...gallery, items });
			expect(blueskyPostPreview(thread({ embed }), site)).toBeUndefined();
			expect(blueskyStatus(thread({ embed }), site)).toBeUndefined();
			expect(
				blueskyStatus(thread({ embed: quoted({ embeds: [embed] }) }), site)?.content
			).not.toContain('blockquote');
		}
	});
	it('requires a synchronous true from configured policies, including on posts and quotes', () => {
		for (const result of [undefined, 1, Promise.resolve(false), Promise.resolve(true)]) {
			// Simulate a JavaScript policy that violates the TypeScript contract.
			const visible = (view: unknown) => (view === author ? true : (result as unknown as boolean));
			expect(blueskyProfilePreview({ ...author }, { ...site, visible })).toBeUndefined();
			expect(blueskyPostPreview(thread(), { ...site, visible })).toBeUndefined();
			const data = thread({ embed: quoted() });
			const status = blueskyStatus(data, {
				...site,
				visible: (view) => view === data.thread.post || visible(view)
			});
			expect(status?.content).toBe('<p>Hi &lt;script&gt;</p>');
			expect(blueskyStatus(data, { ...site, visible: () => true })?.content).toContain('Quoted');
		}
	});
});

describe('optional status previews', () => {
	it('checks thumbnail origins and omits unavailable quotes and invalid timestamps', () => {
		const media = {
			...images,
			images: [
				{ fullsize: `${cdn}/full`, thumb: `${cdn}/small` },
				{ fullsize: 'https://other.example/img', thumb: `${cdn}/fallback` }
			]
		};
		const embed = {
			$type: 'app.bsky.embed.recordWithMedia#view',
			media,
			record: quoted({ $type: 'app.bsky.embed.record#viewBlocked' })
		};
		const result = blueskyStatus(thread({ embed }), site)!;
		expect(result.media_attachments[0]).toMatchObject({
			url: `${cdn}/full`,
			preview_url: `${cdn}/small`
		});
		expect(result.media_attachments[1].url).toBe(`${cdn}/fallback`);
		expect(result.content).not.toContain('Quoted');
		const data = thread({ record: { ...record, createdAt: 'not a date' } });
		expect(activityUrl(data, site)).toBeUndefined();
		expect(blueskyStatus(data, site)).toBeUndefined();
		expect(blueskyPostPreview(data, site)).toBeDefined();
	});
	it('round trips canonical bounded decimal ids only', () => {
		for (const identity of [
			{ did, rkey: 'abc' },
			{ did: 'did:web:site.example', rkey: '1:2_A-~' }
		]) {
			const id = encodeStatusId(identity)!;
			expect(decodeStatusId(id)).toEqual(identity);
			expect(decodeStatusId('0' + id)).toBeUndefined();
		}
		for (const id of ['', '0', '-1', '1e9', '9'.repeat(255), '12'])
			expect(decodeStatusId(id)).toBeUndefined();
		for (const rkey of ['', '..', 'a/b', 'a'.repeat(130)])
			expect(encodeStatusId({ did, rkey })).toBeUndefined();
	});
	it('links safe UTF-8 spans and quotes without leaking media or raw records', () => {
		const facet = (byteStart: number, byteEnd: number, uri: string) => ({
			index: { byteStart, byteEnd },
			features: [{ $type: 'app.bsky.richtext.facet#link', uri }]
		});
		const data = thread({
			record: {
				...record,
				text: '😀 link\n<x>',
				secret: 'PRIVATE',
				facets: [facet(1, 6, origin), facet(5, 9, `${origin}/ok`), facet(10, 13, 'javascript:bad')]
			},
			embed: { $type: 'app.bsky.embed.recordWithMedia#view', media: images, record: quoted() }
		});
		const status = blueskyStatus(data, site)!;
		expect(status.content).toContain(`😀 <a href="${origin}/ok"`);
		expect(status.content).toContain('link</a><br>&lt;x&gt;');
		expect(status.content).toContain('Quoted &lt;img&gt;');
		expect(status.created_at).toBe('2026-03-01T20:00:00.000Z');
		expect(status.application.name).toBe(site.siteName);
		expect(status.media_attachments.map((x) => x.description)).toEqual([
			'Photo 1',
			'Photo 2',
			'Photo 3',
			'Photo 4'
		]);
		expect(JSON.stringify(status)).not.toMatch(/PRIVATE|javascript:/);
		const url = activityUrl(data, site);
		expect(url).toBe(`${origin}/users/${author.handle}/statuses/${status.id}`);
		expect(renderPreviewHead({ ...preview, activityUrl: url }, site)).toContain(
			`type="application/activity+json" href="${url}"`
		);
	});
});
