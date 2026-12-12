import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import Avatar from '../lib/components/Avatar.svelte';
import { blueskyAvatarUrl } from '../lib/social.js';

const avatar = 'https://cdn.bsky.app/img/avatar/plain/did:plc:example/bafkreiexample';
const thumbnail = avatar.replace('/avatar/', '/avatar_thumbnail/');

it('requests WebP for plain Bluesky avatars and thumbnails', () => {
	for (const base of [avatar, thumbnail]) {
		for (const suffix of ['', '@jpeg', '@jpg']) {
			const src = base + suffix;
			const { body } = render(Avatar, { props: { name: 'Person', src } });
			expect(body).toContain(`src="${base}@webp"`);
			expect(blueskyAvatarUrl(src, true)).toBe(`${thumbnail}@webp`);
		}
	}
});

it('keeps explicit WebP and PNG formats when requesting a thumbnail', () => {
	for (const format of ['webp', 'png']) {
		const src = `${avatar}@${format}`;
		expect(blueskyAvatarUrl(src)).toBe(src);
		expect(blueskyAvatarUrl(src, true)).toBe(`${thumbnail}@${format}`);
	}
});

it('leaves other URLs alone, including in attendee thumbnails', () => {
	for (const src of [
		`${avatar}@jpeg?signature=abc`,
		`${avatar}?signature=abc`,
		`${avatar}#fragment`,
		`${avatar}/extra@jpeg`,
		avatar.replace('cdn.bsky.app', 'cdn.bsky.app.example.org'),
		avatar.replace('/avatar/', '/feed_thumbnail/'),
		avatar.replace('/plain/', '/signed/'),
		'https://example.org/avatar/photo@jpeg',
		'/avatar/photo.jpg',
		'blob:https://example.org/photo'
	]) {
		expect(blueskyAvatarUrl(src)).toBe(src);
		expect(blueskyAvatarUrl(src, true)).toBe(src);
	}
});
