import { normalizePreview, text, trusted, type PreviewImage, type PreviewSite } from './head.js';

export interface BlueskySite extends PreviewSite {
	siteName: string;
	/** Absolute app links. Defaults to /profile/{did}[/post/{rkey}]. */
	permalink?: (did: string, rkey?: string) => string;
	/** Synchronous policy for authors, posts (including quotes) and profiles. Only true allows display. */
	visible?: (view: unknown) => boolean;
}

export interface PostIdentity {
	did: string;
	rkey: string;
}

type Json = Record<string, unknown>;
export function object(value: unknown): Json {
	return value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {};
}

function domain(value: string) {
	return (
		value.length <= 253 &&
		/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(value)
	);
}
export function validDid(did: unknown): did is string {
	return (
		typeof did === 'string' &&
		(/^did:plc:[a-z2-7]{24}$/.test(did) || (did.startsWith('did:web:') && domain(did.slice(8))))
	);
}
export function validKey(key: unknown): key is string {
	return (
		typeof key === 'string' && key !== '.' && key !== '..' && /^[a-zA-Z0-9._~:-]{1,512}$/.test(key)
	);
}
export function permalink(site: BlueskySite, did: string, key?: string) {
	const url = site.permalink
		? site.permalink(did, key)
		: `${site.origin}/profile/${did}${key ? `/post/${key}` : ''}`;
	return trusted(url, [site.origin]);
}

function restricted(view: Json) {
	const viewer = object(view.viewer);
	const labels = view.labels;
	// Unknown labels may be custom warnings; don't guess a labeler's policy.
	const values = Array.isArray(labels) ? labels : object(labels).values;
	return !!(
		view.error ||
		view.private ||
		(view.visibility != null && view.visibility !== 'public') ||
		(typeof view.$type === 'string' && /blocked|notfound|detached|deleted/i.test(view.$type)) ||
		view.hidden ||
		view.deleted ||
		view.blocked ||
		view.notFound ||
		view.detached ||
		view.sensitive ||
		view.spoiler ||
		view.contentWarning ||
		view.warning ||
		view.takedown ||
		viewer.blocking ||
		viewer.blockedBy ||
		viewer.blockingByList ||
		viewer.muted ||
		viewer.mutedByList ||
		(labels != null && (!Array.isArray(values) || values.length !== 0))
	);
}

function actor(input: unknown, site: BlueskySite) {
	const a = object(input);
	const { did, handle } = a;
	if (
		!validDid(did) ||
		typeof handle !== 'string' ||
		!domain(handle) ||
		handle.toLowerCase().endsWith('.invalid') ||
		restricted(a) ||
		(site.visible !== undefined && site.visible(a) !== true)
	)
		return;
	const url = permalink(site, did);
	if (!url) return;
	const name = text(a.displayName, 80);
	return {
		did,
		handle,
		url,
		name: name || `@${handle}`,
		title: name ? `${name} (@${handle})` : `@${handle}`,
		avatar: mediaUrl(a.avatar, site)
	};
}

function mediaUrl(value: unknown, site: BlueskySite) {
	return trusted(value, site.imageOrigins ?? []);
}

export function blueskyProfilePreview(profile: unknown, site: BlueskySite, card?: PreviewImage) {
	const a = actor(profile, site);
	if (!a) return;
	const data = object(profile);
	if (typeof data.description === 'string' && data.description.includes('||')) return;
	const banner = mediaUrl(data.banner, site);
	const image =
		card ??
		(banner
			? { url: banner, alt: `Banner for ${a.name}` }
			: a.avatar
				? { url: a.avatar, alt: `Avatar of ${a.name}` }
				: undefined);
	return normalizePreview(
		{
			title: a.title,
			description: text(data.description, 500),
			type: 'profile',
			siteName: site.siteName,
			url: a.url,
			image,
			large: !!(card || banner)
		},
		site
	);
}

function media(wrapper: Json, site: BlueskySite) {
	if (restricted(wrapper)) return;
	const embed =
		wrapper.$type === 'app.bsky.embed.recordWithMedia#view' ? object(wrapper.media) : wrapper;
	if (embed !== wrapper && restricted(embed)) return;
	const items: (PreviewImage & { thumb?: string })[] = [];
	function add(src: unknown, alt: unknown, thumbnail?: unknown) {
		const thumb = mediaUrl(thumbnail, site);
		const url = mediaUrl(src, site) ?? thumb;
		if (url) items.push({ url, thumb, alt: text(alt, 1000) });
	}
	switch (embed.$type) {
		case 'app.bsky.embed.images#view':
			if (!Array.isArray(embed.images) || embed.images.length > 4) return;
			for (const image of embed.images) {
				const item = object(image);
				if (restricted(item)) return;
				add(item.fullsize, item.alt, item.thumb);
			}
			break;
		case 'app.bsky.embed.gallery#view':
			// Use the record ceiling for public views too. Check even the undisplayed tail.
			if (!Array.isArray(embed.items) || embed.items.length > 20) return;
			for (const entry of embed.items) {
				const item = object(entry);
				if (restricted(item)) return;
				if (items.length < 4 && item.$type === 'app.bsky.embed.gallery#viewImage')
					add(item.fullsize, item.alt, item.thumbnail);
			}
			break;
		case 'app.bsky.embed.video#view':
			add(embed.thumbnail, embed.alt);
			break;
		case 'app.bsky.embed.external#view': {
			const link = object(embed.external);
			if (restricted(link)) return;
			add(link.thumb, link.title);
			break;
		}
	}
	return items;
}

function postData(view: Json, site: BlueskySite, quote = false) {
	const author = actor(view.author, site);
	const record = object(quote ? view.value : view.record);
	if (
		!author ||
		restricted(view) ||
		restricted(record) ||
		restricted(object(record.embed)) ||
		(site.visible !== undefined && site.visible(view) !== true) ||
		record.$type !== 'app.bsky.feed.post'
	)
		return;
	if (
		quote &&
		view.embeds != null &&
		(!Array.isArray(view.embeds) ||
			view.embeds.length > 4 ||
			view.embeds.some((embed) => !media(object(embed), site)))
	)
		return;
	const prefix = `at://${author.did}/app.bsky.feed.post/`;
	if (typeof view.uri !== 'string' || !view.uri.startsWith(prefix)) return;
	const rkey = view.uri.slice(prefix.length);
	if (!validKey(rkey)) return;
	const url = permalink(site, author.did, rkey);
	const body = record.text;
	if (!url || typeof body !== 'string' || body.length > 3000 || body.includes('||')) return;
	const facets = record.facets ?? [];
	if (!Array.isArray(facets) || facets.length > 300) return;
	for (const facet of facets) {
		const features = object(facet).features;
		if (
			!Array.isArray(features) ||
			features.length > 16 ||
			features.some((f) => {
				const type = object(f).$type;
				return typeof type !== 'string' || /spoiler|warning/i.test(type);
			})
		)
			return;
	}
	return { author, rkey, url, body, facets, createdAt: record.createdAt };
}

/** Accept a getPostThread response, not an arbitrary record or authenticated feed item. */
export function publicPost(response: unknown, site: BlueskySite) {
	const data = object(response);
	const thread = object(data.thread);
	if (
		restricted(data) ||
		restricted(thread) ||
		thread.$type !== 'app.bsky.feed.defs#threadViewPost'
	)
		return;
	const view = object(thread.post);
	const post = postData(view, site);
	const embed = object(view.embed);
	if (!post) return;
	const combined = embed.$type === 'app.bsky.embed.recordWithMedia#view';
	const images = media(embed, site);
	if (!images) return;
	const wrapper = combined ? object(embed.record) : embed;
	const quoted = object(wrapper.record);
	const quote =
		wrapper.$type === 'app.bsky.embed.record#view' &&
		!restricted(wrapper) &&
		quoted.$type === 'app.bsky.embed.record#viewRecord'
			? postData(quoted, site, true)
			: undefined;
	return { ...post, images, quote };
}

export function blueskyPostPreview(response: unknown, site: BlueskySite, card?: PreviewImage) {
	const post = publicPost(response, site);
	if (!post) return;
	const { author, images, body, url } = post;
	const image =
		card ??
		images[0] ??
		(author.avatar ? { url: author.avatar, alt: `Avatar of ${author.name}` } : undefined);
	return normalizePreview(
		{
			title: author.title,
			description: body,
			type: 'article',
			siteName: site.siteName,
			url,
			image,
			large: !!(card || images.length)
		},
		site
	);
}
