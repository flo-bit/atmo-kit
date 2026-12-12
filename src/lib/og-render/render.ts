import { isHandle } from '@atcute/lexicons/syntax';
import { initSync, Renderer, type Node } from '@takumi-rs/wasm';
import { checkJpeg } from './images.js';

/** Image fields are immutable revision identifiers, not URLs to fetch. */
export type OgCard = { brand: string } & (
	| {
			kind: 'profile';
			displayName?: string;
			handle?: string;
			bio?: string;
			avatar?: string;
			banner?: string;
	  }
	| {
			kind: 'article' | 'collection' | 'event';
			title: string;
			description?: string;
			byline?: string;
			artwork?: string;
	  }
);

export interface OgAssets {
	wasm: WebAssembly.Module | ArrayBuffer;
	regular: ArrayBuffer;
	bold: ArrayBuffer;
	/** Resolve an immutable reference to a trusted JPEG or throw on transient failures. */
	loadImage?: (ref: string) => Promise<Uint8Array>;
}

function clean(value = '') {
	return value
		.slice(0, 512)
		.replace(/[\p{Cc}\p{Bidi_Control}\s]+/gu, ' ')
		.trim()
		.toWellFormed();
}

function box(left: number, top: number, width: number, height: number) {
	return { position: 'absolute' as const, left, top, width, height, overflow: 'hidden' as const };
}

const ink = '#18181b';
const muted = '#52525b';
function text(
	value: string | undefined,
	left: number,
	top: number,
	width: number,
	fontSize: number,
	lines = 1,
	color = ink,
	bold = false
): Node {
	return {
		type: 'container',
		style: {
			...box(left, top, width, Math.ceil(fontSize * 1.3 * lines)),
			fontSize,
			lineHeight: 1.3,
			fontWeight: bold ? 700 : 400,
			color,
			lineClamp: lines,
			textOverflow: 'ellipsis',
			wordBreak: 'break-word'
		},
		children: [{ type: 'text', text: clean(value) }]
	};
}

function image(
	src: string,
	left: number,
	top: number,
	width: number,
	height: number,
	borderRadius = 0
): Node {
	return {
		type: 'image',
		src,
		style: { ...box(left, top, width, height), objectFit: 'cover', borderRadius }
	};
}

function profile(card: Extract<OgCard, { kind: 'profile' }>): Node[] {
	const handle = card.handle?.trim().toLowerCase().replace(/^@/, '') ?? '';
	const label =
		handle.length <= 253 && handle !== 'handle.invalid' && isHandle(handle) ? '@' + handle : '';
	const name = clean(card.displayName);
	const title = name || label || 'Profile';
	const secondary = name && label && label !== name ? label : '';
	const initial = [...(name || label.slice(1))][0]?.toUpperCase() || '?';
	const nodes: Node[] = [
		card.banner
			? image('banner', 0, 0, 1200, 222)
			: {
					type: 'container',
					style: {
						...box(0, 0, 1200, 222),
						backgroundImage: 'linear-gradient(115deg, #fce7f3, #f9a8d4)'
					}
				},
		{
			type: 'container',
			style: { ...box(56, 123, 192, 192), borderRadius: 96, backgroundColor: '#fff' }
		},
		card.avatar
			? image('avatar', 64, 131, 176, 176, 88)
			: {
					type: 'container',
					style: {
						...box(64, 131, 176, 176),
						borderRadius: 88,
						backgroundColor: '#831843',
						color: '#fff',
						fontSize: 78,
						fontWeight: 700,
						display: 'flex',
						justifyContent: 'center',
						alignItems: 'center'
					},
					children: [{ type: 'text', text: initial }]
				},
		text(title, 64, 330, 1072, title.length > 28 ? 48 : 62, 1, ink, true),
		text(card.bio, 64, secondary ? 476 : 434, 1072, 34, 3, muted)
	];
	if (secondary) nodes.push(text(secondary, 64, 410, 1072, 32, 1, '#71717a'));
	return nodes;
}

function story(card: Exclude<OgCard, { kind: 'profile' }>): Node[] {
	const width = card.artwork ? 640 : 1072;
	const size = card.title.length > 58 ? 52 : 64;
	const nodes: Node[] = [text(card.title, 64, 110, width, size, 3, ink, true)];
	if (card.byline) nodes.push(text(card.byline, 64, 56, width, 29, 1, '#be185d', true));
	if (card.description) nodes.push(text(card.description, 64, 380, width, 32, 3, muted));
	if (card.artwork) nodes.push(image('artwork', 760, 0, 440, 630));
	return nodes;
}

/** Low-level renderer for local jobs and the budgeted miss path. Never takes HTML or fetches URLs. */
export async function renderOgCard(
	card: OgCard,
	assets: OgAssets
): Promise<Uint8Array<ArrayBuffer>> {
	const refs =
		card.kind === 'profile'
			? { avatar: card.avatar, banner: card.banner }
			: { artwork: card.artwork };
	const images = await Promise.all(
		Object.entries(refs).flatMap(([src, ref]) => (ref ? [asyncImage(src, ref)] : []))
	);
	async function asyncImage(src: string, ref: string) {
		if (!assets.loadImage) throw new Error('Missing OG image loader');
		const data = await assets.loadImage(ref);
		checkJpeg(data);
		return { src, data, cache: 'none' as const };
	}
	const children = card.kind === 'profile' ? profile(card) : story(card);
	const brand = text(
		card.brand,
		card.kind === 'profile' ? 300 : 64,
		card.kind === 'profile' ? 259 : 535,
		card.kind === 'profile' ? 836 : 620,
		28,
		1,
		'#71717a',
		true
	);
	if (card.kind === 'profile') brand.style = { ...brand.style, textAlign: 'right' };
	children.push(brand);
	const node: Node = {
		type: 'container',
		style: { width: 1200, height: 630, backgroundColor: '#fff', fontFamily: 'Noto Sans' },
		children
	};
	initSync({ module: assets.wasm });
	const renderer = new Renderer();
	try {
		for (const [weight, data] of [
			[400, assets.regular],
			[700, assets.bold]
		] as const) {
			if (!data.byteLength || data.byteLength > 1024 * 1024) throw new Error('Invalid OG font');
			await renderer.registerFont({ name: 'Noto Sans', weight, style: 'normal', data });
		}
		return await renderer.render(node, {
			width: 1200,
			height: 630,
			format: 'jpeg',
			quality: 84,
			images
		});
	} finally {
		renderer.free();
	}
}
