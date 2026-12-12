import { claim, type OgBudget } from './budget.js';
import { checkJpeg } from './images.js';
import { renderOgCard, type OgAssets, type OgCard } from './render.js';

// Bump for template, rendering or bundled font changes.
const TEMPLATE = 'v1';
const MAX_CARD = 1024 * 1024;

interface Bucket {
	get(key: string): Promise<{
		size: number;
		arrayBuffer(): Promise<ArrayBuffer>;
		body: { cancel(): Promise<void> };
	} | null>;
	put(key: string, value: ArrayBuffer): Promise<unknown>;
}
interface Edge {
	match(url: string): Promise<Response | undefined>;
	put(url: string, response: Response): Promise<unknown>;
}

export interface OgImageOptions {
	request: Request;
	/** Stable trusted app/environment scope, never request-derived. */
	app: string;
	/** Only after checking current public visibility. null denies even conditional requests. */
	card: OgCard | null;
	/** Bump for app font, selection or image transformation changes. */
	revision?: string;
	assets: OgAssets;
	bucket?: Bucket;
	budget?: OgBudget;
	/** Private named cache; use a fixed same-zone HTTPS origin. */
	edge?: { cache: Edge; origin: string };
	/** Site-wide static PNG/JPEG. No cookies, session or conditional headers. */
	fallback: () => Promise<Response>;
	onError?: (error: unknown) => void;
}

async function version({ app, revision }: OgImageOptions, card: OgCard) {
	const fields =
		card.kind === 'profile'
			? [card.displayName, card.handle, card.bio, card.avatar, card.banner]
			: [card.title, card.description, card.byline, card.artwork];
	const basis = JSON.stringify([TEMPLATE, app, revision, card.kind, card.brand, ...fields]);
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(basis));
	const hash = Array.from(new Uint8Array(digest), (byte) =>
		byte.toString(16).padStart(2, '0')
	).join('');
	return { key: `og/${app}/${TEMPLATE}/${hash}.jpg`, etag: `W/"${hash}"` };
}

// Best effort, not authentication. A verified bulk category overrides a spoofed social UA.
function policy(request: Request) {
	const category = (request as Request & { cf?: { verifiedBotCategory?: string } }).cf
		?.verifiedBotCategory;
	if (category && /^(AI Crawler|AI Assistant|Search Engine Crawler|Archiver)$/i.test(category))
		return 'bulk';
	const ua = request.headers.get('user-agent') ?? '';
	if (
		/\b(?:Twitterbot|facebookexternalhit|Facebot|LinkedInBot|Slackbot|Discordbot|TelegramBot|WhatsApp|SkypeUriPreview|Bluesky|Cardyb|Mastodon|Pleroma|Akkoma|Misskey|GoToSocial|Iframely|Embedly)\b/i.test(
			ua
		)
	)
		return 'social';
	return /bot\b|crawl|spider|scrapy|GoogleOther|BingPreview|ChatGPT-User|Claude-User|Perplexity-User|python-requests|python-urllib/i.test(
		ua
	)
		? 'bulk'
		: 'regular';
}

async function fallback(options: OgImageOptions) {
	try {
		const asset = await options.fallback();
		const type = asset.headers.get('content-type')?.split(';')[0];
		if (asset.status !== 200 || (type !== 'image/jpeg' && type !== 'image/png')) {
			await asset.body?.cancel();
			throw new Error('Invalid OG fallback');
		}
		const head = options.request.method === 'HEAD';
		if (head) await asset.body?.cancel();
		return new Response(head ? null : asset.body, {
			headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=60', 'X-OG-Fallback': '1' }
		});
	} catch (error) {
		options.onError?.(error);
		return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } });
	}
}

async function read(bucket: Bucket, key: string) {
	const stored = await bucket.get(key);
	if (!stored) return null;
	if (stored.size > MAX_CARD) {
		await stored.body.cancel();
		throw new Error('Oversized cached OG image');
	}
	return stored.arrayBuffer();
}

// Share only completed bytes across requests, never another request's response stream.
const pending = new WeakMap<Bucket, Map<string, Promise<ArrayBuffer | null>>>();
async function generate(
	options: OgImageOptions,
	bucket: Bucket,
	card: OgCard,
	key: string,
	social: boolean
) {
	if (!options.budget) return null;
	const release = await claim(options.budget, options.app, key, social);
	if (!release) return null;
	// Close the race between our first GET and another isolate's PUT + release.
	let bytes = await read(bucket, key);
	if (!bytes) {
		const image = await renderOgCard(card, options.assets);
		const { width, height } = checkJpeg(image);
		if (image.length > MAX_CARD || width !== 1200 || height !== 630)
			throw new Error('Invalid OG output');
		bytes = image.slice().buffer;
		await bucket.put(key, bytes);
	}
	await release().catch((error) => options.onError?.(error));
	return bytes;
}

/** Serve only current public data. Cache hits need no budget; misses always require a D1 lease and R2. */
export async function serveOgImage(options: OgImageOptions): Promise<Response> {
	const { request, app, card, bucket, edge } = options;
	if (!card) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
	const head = request.method === 'HEAD';
	if (!head && request.method !== 'GET')
		return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
	if (!/^[a-z0-9][a-z0-9_-]{0,62}$/.test(app)) return fallback(options);
	try {
		const { key, etag } = await version(options, card);
		const headers = { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', ETag: etag };
		const condition = request.headers.get('if-none-match');
		if (
			condition?.trim() === '*' ||
			condition?.split(',').some((t) => t.trim().replace(/^W\//, '') === etag.slice(2))
		)
			return new Response(null, { status: 304, headers });
		const url = `${edge?.origin}/${key}`;
		if (edge) {
			const hit = await edge.cache.match(url).catch((error) => options.onError?.(error));
			if (hit) {
				if (head) await hit.body?.cancel();
				return new Response(head ? null : hit.body, { headers });
			}
		}
		if (!bucket) return fallback(options);
		let bytes = await read(bucket, key);
		if (!bytes) {
			const client = policy(request);
			if (head || client === 'bulk' || !options.budget) return fallback(options);
			let jobs = pending.get(bucket);
			if (!jobs) pending.set(bucket, (jobs = new Map()));
			let job = jobs.get(key);
			if (!job) {
				const active = jobs;
				job = generate(options, bucket, card, key, client === 'social').finally(() =>
					active.delete(key)
				);
				jobs.set(key, job);
			}
			bytes = await job;
		}
		if (!bytes) return fallback(options);
		if (edge && !head) {
			const entry = new Response(bytes, {
				headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400' }
			});
			await edge.cache.put(url, entry).catch((error) => options.onError?.(error));
		}
		return new Response(head ? null : bytes, { headers });
	} catch (error) {
		options.onError?.(error);
		return fallback(options);
	}
}
