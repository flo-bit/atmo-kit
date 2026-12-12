import {
	object,
	permalink,
	publicPost,
	validDid,
	validKey,
	type BlueskySite,
	type PostIdentity
} from './bluesky.js';
import { escapeHtml, text, trusted } from './head.js';

// A non-zero sentinel followed by base-128 ASCII digits, printed in decimal for
// status clients. Keep the CPU and path length bounded in both directions.
export function encodeStatusId({ did, rkey }: PostIdentity) {
	if (!validDid(did) || !validKey(rkey)) return;
	const source = `${did}/${rkey}`;
	if (source.length > 120) return;
	let n = 1n;
	for (const c of source) n = n * 128n + BigInt(c.charCodeAt(0));
	return n.toString();
}

export function decodeStatusId(id: string): PostIdentity | undefined {
	if (typeof id !== 'string' || !/^[1-9][0-9]{0,253}$/.test(id)) return;
	let n = BigInt(id);
	let value = '';
	while (n > 1n) {
		value = String.fromCharCode(Number(n % 128n)) + value;
		n /= 128n;
	}
	const [did, rkey] = value.split('/');
	return encodeStatusId({ did, rkey }) === id ? { did, rkey } : undefined;
}

/** Discovery hint only. The app must serve the matching status route. */
export function activityUrl(response: unknown, site: BlueskySite) {
	const post = publicPost(response, site);
	if (!post) return;
	const id = encodeStatusId({ did: post.author.did, rkey: post.rkey });
	if (id && timestamp(post.createdAt) && text(site.siteName, 80))
		return trusted(`${site.origin}/users/${post.author.handle}/statuses/${id}`, [site.origin]);
}

function timestamp(value: unknown) {
	if (
		typeof value !== 'string' ||
		!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(Z|[+-]\d\d:\d\d)$/.test(value)
	)
		return;
	const date = new Date(value);
	if (Number.isFinite(date.getTime())) return date.toISOString();
}

type Post = NonNullable<ReturnType<typeof publicPost>>;
export interface StatusSite extends BlueskySite {
	/** Additional exact HTTPS origins for user-authored links (not media). */
	linkOrigins?: readonly string[];
}

function anchor(url: string, label: string) {
	return `<a href="${escapeHtml(url)}" rel="nofollow noopener noreferrer">${label}</a>`;
}

function linked(post: Pick<Post, 'body' | 'facets'>, site: StatusSite) {
	const bytes = new TextEncoder().encode(post.body);
	const decoder = new TextDecoder();
	const segment = (start: number, end?: number) =>
		escapeHtml(decoder.decode(bytes.subarray(start, end)))
			.replace(/\r?\n/g, '<br>')
			.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, ' ');
	const boundary = (n: unknown): n is number =>
		typeof n === 'number' &&
		Number.isInteger(n) &&
		n >= 0 &&
		n <= bytes.length &&
		(bytes[n] & 192) !== 128;
	const spans: { start: number; end: number; href: string }[] = [];
	for (const raw of post.facets) {
		const facet = object(raw);
		const { byteStart: start, byteEnd: end } = object(facet.index);
		if (!boundary(start) || !boundary(end) || end <= start) continue;
		const feature = object((facet.features as unknown[])[0]);
		let href;
		if (feature.$type === 'app.bsky.richtext.facet#link')
			href = trusted(feature.uri, [site.origin, ...(site.linkOrigins ?? [])]);
		if (feature.$type === 'app.bsky.richtext.facet#mention' && validDid(feature.did))
			href = permalink(site, feature.did);
		if (href) spans.push({ start, end, href });
	}
	let cursor = 0;
	let html = '';
	for (const { start, end, href } of spans.sort((a, b) => a.start - b.start)) {
		if (start < cursor) continue;
		html += segment(cursor, start) + anchor(href, segment(start, end));
		cursor = end;
		// Bound amplification from long facet URLs; keep remaining text unlinked.
		if (html.length > 16384) break;
	}
	return html + segment(cursor);
}

/** Public Mastodon-shaped JSON subset for unfurlers, not an ActivityPub object. */
export function blueskyStatus(response: unknown, site: StatusSite) {
	const post = publicPost(response, site);
	if (!post) return;
	const { author, rkey, url, quote, images } = post;
	const created_at = timestamp(post.createdAt);
	const id = encodeStatusId({ did: author.did, rkey });
	const name = text(site.siteName, 80);
	if (!id || !created_at || !name) return;
	let content = `<p>${linked(post, site)}</p>`;
	if (quote)
		content += `<blockquote>${anchor(quote.url, escapeHtml(quote.author.title))}<br>${linked(quote, site)}</blockquote>`;
	return {
		id,
		created_at,
		url,
		uri: url,
		content,
		visibility: 'public' as const,
		sensitive: false,
		spoiler_text: '',
		reblog: null,
		application: { name, website: site.origin },
		account: {
			id: author.did,
			username: author.handle,
			acct: author.handle,
			display_name: author.name,
			url: author.url,
			avatar: author.avatar ?? '',
			avatar_static: author.avatar ?? '',
			emojis: []
		},
		media_attachments: images.map((image, index) => ({
			id: String(index + 1),
			type: 'image' as const,
			url: image.url,
			preview_url: image.thumb ?? image.url,
			description: image.alt || null
		})),
		emojis: [],
		mentions: [],
		tags: []
	};
}
