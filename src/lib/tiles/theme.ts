/**
 * The host's theme, handed to a running tile over tp-data (https://dasl.ing/tp-data.html): a
 * payload `{ theme }` once the tile calls `listen()`, and again whenever the theme changes.
 * A tile that never listens gets nothing and runs as before.
 */
export type TileTheme = {
	/** Light or dark: what the page around the tile shows. */
	scheme: 'light' | 'dark';
	/** The page's accent colour, its middle shade, as `#rrggbb`. */
	accent?: string;
	/** The page's neutral colour, its middle shade, as `#rrggbb`. */
	base?: string;
	/** What the tile sits on, as `#rrggbb`. */
	background?: string;
	/** Text on that background, as `#rrggbb`. */
	foreground?: string;
};

/** What the payload holds: tp-data carries anything, so the theme goes under its own key. */
export type TileThemePayload = { theme: TileTheme };

const HEX = /^#[0-9a-f]{6}$/;

let probe: CanvasRenderingContext2D | null | undefined;
/**
 * A CSS colour as `#rrggbb` (alpha dropped), or undefined when the browser does not take it.
 * Tailwind's colours are `oklch()`, which an older canvas or a tile's own code may not read.
 */
export function hexColor(value: string | undefined): string | undefined {
	const color = value?.trim();
	if (!color || typeof document === 'undefined') return undefined;
	if (HEX.test(color.toLowerCase())) return color.toLowerCase();
	probe ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
	if (!probe) return undefined;
	// A colour the canvas does not take leaves the fill as it was: two fills tell.
	const read = (fallback: string) => {
		probe!.fillStyle = fallback;
		probe!.fillStyle = color;
		probe!.clearRect(0, 0, 1, 1);
		probe!.fillRect(0, 0, 1, 1);
		const [r, g, b] = probe!.getImageData(0, 0, 1, 1).data;
		return `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
	};
	const one = read('#000000');
	return one === read('#ffffff') ? one : undefined;
}

/** Whether Kit's `dark:` applies at `el`: a `dark` class or data-theme above it, else the browser. */
export function tileScheme(el: Element): 'light' | 'dark' {
	const dark = el.closest('.dark, [data-theme="dark"]');
	const light = el.closest('.light, [data-theme="light"]');
	if (dark || light) {
		// The nearer one wins.
		if (!light) return 'dark';
		if (!dark) return 'light';
		return light.contains(dark) ? 'dark' : 'light';
	}
	return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches
		? 'dark'
		: 'light';
}

/**
 * The theme at `el`, as Kit's player shows it: the scheme of Kit's `dark:`, the middle shades
 * of the `--accent-*` and `--base-*` ramps there, and `el`'s own background and text colours
 * (the nearest background that is not transparent).
 */
export function readTileTheme(el: Element): TileTheme {
	const style = getComputedStyle(el);
	const theme: TileTheme = { scheme: tileScheme(el) };
	const accent = hexColor(style.getPropertyValue('--accent-500'));
	const base = hexColor(style.getPropertyValue('--base-500'));
	let background: string | undefined;
	for (let node: Element | null = el; node && !background; node = node.parentElement) {
		const bg = getComputedStyle(node).backgroundColor;
		if (bg && !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(bg)) background = hexColor(bg);
	}
	const foreground = hexColor(style.color);
	if (accent) theme.accent = accent;
	if (base) theme.base = base;
	if (background) theme.background = background;
	if (foreground) theme.foreground = foreground;
	return theme;
}

/** A theme an app passed, held to the shape tiles are told to expect. */
export function cleanTileTheme(theme: Partial<TileTheme>): TileTheme {
	const clean: TileTheme = { scheme: theme.scheme === 'dark' ? 'dark' : 'light' };
	for (const key of ['accent', 'base', 'background', 'foreground'] as const) {
		const color = hexColor(theme[key]);
		if (color) clean[key] = color;
	}
	return clean;
}

/**
 * Calls `changed` when what decides the theme may have changed: the `class`, `style` or
 * `data-theme` of the root element or the body, and the browser's light or dark preference.
 * Returns what stops it.
 */
export function watchTileTheme(changed: () => void): () => void {
	const observer = new MutationObserver(changed);
	const attributeFilter = ['class', 'style', 'data-theme'];
	observer.observe(document.documentElement, { attributes: true, attributeFilter });
	if (document.body) observer.observe(document.body, { attributes: true, attributeFilter });
	const query = matchMedia('(prefers-color-scheme: dark)');
	query.addEventListener('change', changed);
	return () => {
		observer.disconnect();
		query.removeEventListener('change', changed);
	};
}
