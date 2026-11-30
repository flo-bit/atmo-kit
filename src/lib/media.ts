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

/**
 * An image with what the browser needs before it loads: its size, so that its space is kept
 * (no layout shift), and smaller versions to choose from. Only `src` is required; each other
 * field is left off the `<img>` when absent.
 */
export type SizedImage = {
	src: string;
	/** Candidates with width descriptors, e.g. `a.webp 1000w, b.webp 2000w`. */
	srcset?: string;
	sizes?: string;
	/** Intrinsic size in pixels; set both or neither. */
	width?: number;
	height?: number;
	loading?: 'lazy' | 'eager';
	fetchpriority?: 'high' | 'low' | 'auto';
};
