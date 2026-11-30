/** Provider-neutral images; callers own URL validation, hydration and moderation policy. */
export type Photo = {
	id?: string;
	src: string;
	thumbnail?: string;
	alt?: string;
	width?: number;
	height?: number;
	contentWarning?: boolean;
};

import { safeHttpUrl } from './urls.js';

/**
 * An image with what the browser needs before it loads: its size, so that its space is kept
 * (no layout shift), and smaller versions to choose from. Only `src` is required; each other
 * field is left off the `<img>` when absent or invalid.
 */
export type SizedImage = {
	src: string;
	/** Candidates with width descriptors, e.g. `a.webp 1000w, b.webp 2000w`. */
	srcset?: string;
	/** Used with `srcset`; `100vw` when there is none. */
	sizes?: string;
	/** Intrinsic size in pixels; both or neither. */
	width?: number;
	height?: number;
	/** Without it, an image loads lazily unless its `fetchpriority` is `high`. */
	loading?: 'lazy' | 'eager';
	fetchpriority?: 'high' | 'low' | 'auto';
};

/**
 * An image address that is safe to load: HTTP(S), a path on the app's own origin, or a
 * `blob:` address. Never a script, and never a path a browser would read as another host.
 */
export function safeImageSrc(value: unknown): string | undefined {
	if (typeof value !== 'string' || !value) return undefined;
	const local = (value.startsWith('/') && !value.startsWith('//')) || value.startsWith('blob:');
	if (!local) return safeHttpUrl(value);
	// `/\host` is `//host` to a browser.
	for (const char of value) {
		const code = char.charCodeAt(0);
		if (char === '\\' || code <= 0x20 || code === 0x7f) return undefined;
	}
	return value;
}

/** A positive whole number of pixels, rounded. */
const pixels = (value: unknown) =>
	typeof value === 'number' && Number.isFinite(value) && Math.round(value) > 0
		? Math.round(value)
		: undefined;

/**
 * The safe candidates of a `srcset`, each an address and a width descriptor (`1000w`). An
 * address may itself contain commas, as image-resizing URLs often do.
 */
export function safeSrcset(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const candidates: string[] = [];
	// A candidate is an address, whitespace, then descriptors up to a comma.
	for (const match of value.matchAll(/\s*([^\s]+)((?:\s+[^\s,]+)*)\s*(?:,|$)/g)) {
		if (!match[0].trim()) continue;
		const address = safeImageSrc(match[1].replace(/,+$/, ''));
		const descriptors = match[2].trim().split(/\s+/).filter(Boolean);
		if (address && descriptors.length === 1 && /^[1-9]\d*w$/.test(descriptors[0]))
			candidates.push(`${address} ${descriptors[0]}`);
	}
	return candidates.length ? candidates.join(', ') : undefined;
}

/**
 * An image as an `<img>` can take it: a safe address, valid candidates, both dimensions or
 * neither, and how it loads. A plain address is an image without the rest.
 */
export function sizedImage(
	value: string | SizedImage | null | undefined,
	defaults: Pick<SizedImage, 'loading'> = {}
): SizedImage | undefined {
	const input = typeof value === 'string' ? { src: value } : value;
	const src = safeImageSrc(input?.src);
	if (!input || !src) return undefined;
	const width = pixels(input.width);
	const height = pixels(input.height);
	const srcset = safeSrcset(input.srcset);
	const fetchpriority =
		input.fetchpriority === 'high' ||
		input.fetchpriority === 'low' ||
		input.fetchpriority === 'auto'
			? input.fetchpriority
			: undefined;
	const loading =
		input.loading === 'lazy' || input.loading === 'eager'
			? input.loading
			: fetchpriority === 'high'
				? undefined
				: defaults.loading;
	return {
		src,
		...(srcset
			? { srcset, sizes: (typeof input.sizes === 'string' && input.sizes.trim()) || '100vw' }
			: {}),
		...(width && height ? { width, height } : {}),
		...(loading ? { loading } : {}),
		...(fetchpriority ? { fetchpriority } : {})
	};
}
