export interface PreviewImage {
	url: string;
	alt?: string;
	width?: number;
	height?: number;
	type?: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
}

export interface Preview {
	title: string;
	url: string;
	description?: string;
	siteName?: string;
	type?: 'article' | 'profile' | 'website';
	image?: PreviewImage;
	large?: boolean;
	activityUrl?: string;
}

export interface PreviewSite {
	/** Exact public HTTPS origin, without a trailing slash. */
	origin: string;
	imageOrigins?: readonly string[];
}

export function text(value: unknown, limit: number) {
	if (typeof value !== 'string') return '';
	const clean = value
		.slice(0, limit * 4)
		.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069\s]+/gu, ' ')
		.trim();
	return Array.from(clean).slice(0, limit).join('');
}

export function trusted(value: unknown, origins: readonly string[]) {
	if (
		typeof value !== 'string' ||
		value.length > 2048 ||
		!value.startsWith('https://') ||
		/[\s\\<>"\p{Cc}]/u.test(value)
	)
		return;
	try {
		const url = new URL(value);
		if (
			url.protocol === 'https:' &&
			!url.username &&
			!url.password &&
			origins.includes(url.origin) &&
			url.href.length <= 2048
		)
			return url.href;
	} catch {
		/* Invalid absolute URL. */
	}
}

export function escapeHtml(value: string) {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');
}

function dimension(n?: number) {
	return n && Number.isInteger(n) && n > 0 && n <= 32768 ? n : undefined;
}

export function normalizePreview(input: Preview, site: PreviewSite): Preview | undefined {
	const title = text(input.title, 160);
	const url = trusted(input.url, [site.origin]);
	if (!title || !url) return;
	const image = input.image;
	const src = trusted(image?.url, [site.origin, ...(site.imageOrigins ?? [])]);
	const width = dimension(image?.width);
	const height = dimension(image?.height);
	return {
		title,
		url,
		type: input.type === 'article' || input.type === 'profile' ? input.type : 'website',
		siteName: text(input.siteName, 80) || undefined,
		description: text(input.description, 500) || undefined,
		large: !!src && input.large === true,
		activityUrl: trusted(input.activityUrl, [site.origin]),
		image:
			src && image
				? {
						url: src,
						alt: text(image.alt, 1000) || undefined,
						...(width && height ? { width, height } : {}),
						type:
							image.type &&
							['image/jpeg', 'image/webp', 'image/png', 'image/gif'].includes(image.type)
								? image.type
								: undefined
					}
				: undefined
	};
}

export function renderPreviewHead(input: Preview, site: PreviewSite): string {
	const p = normalizePreview(input, site);
	if (!p) return '';
	const tags = [
		`<title>${escapeHtml(p.title)}</title>`,
		`<link rel="canonical" href="${escapeHtml(p.url)}">`
	];
	if (p.activityUrl)
		tags.push(
			`<link rel="alternate" type="application/activity+json" href="${escapeHtml(p.activityUrl)}">`
		);
	function meta(key: string, value?: string | number) {
		if (value)
			tags.push(
				`<meta ${key.startsWith('og:') ? 'property' : 'name'}="${key}" content="${escapeHtml(String(value))}">`
			);
	}
	meta('description', p.description);
	meta('og:url', p.url);
	meta('og:type', p.type);
	meta('og:site_name', p.siteName);
	meta('twitter:card', p.large ? 'summary_large_image' : 'summary');
	for (const prefix of ['og', 'twitter']) {
		meta(`${prefix}:title`, p.title);
		meta(`${prefix}:description`, p.description);
		meta(`${prefix}:image`, p.image?.url);
		meta(`${prefix}:image:alt`, p.image?.alt);
	}
	meta('og:image:width', p.image?.width);
	meta('og:image:height', p.image?.height);
	meta('og:image:type', p.image?.type);
	return tags.join('');
}

// Tokenize a trusted, well-formed static shell, not arbitrary user HTML. Skip raw text
// and comments before matching tags so e.g. JS strings containing </head> survive.
const token =
	/<!--[\s\S]*?-->|<(script|style|title|noscript|template)\b(?:[^'">]|"[^"]*"|'[^']*')*>[\s\S]*?<\/\1\s*>|<(\/?[\w:-]+)\b(?:[^'">]|"[^"]*"|'[^']*')*>/gi;
function managed(tag: string, name: string) {
	if (name === 'title') return true;
	if (name !== 'meta' && name !== 'link') return false;
	const attrs = new Map<string, string>();
	for (const m of tag.matchAll(/\s+([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
		attrs.set(m[1].toLowerCase(), (m[2] ?? m[3] ?? m[4]).trim().toLowerCase());
	}
	if (name === 'meta')
		return ['name', 'property'].some((key) =>
			/^(description$|og:|twitter:)/.test(attrs.get(key) ?? '')
		);
	const rel = attrs.get('rel')?.split(/\s+/);
	return (
		rel?.includes('canonical') ||
		(rel?.includes('alternate') && attrs.get('type') === 'application/activity+json')
	);
}

/** Leave the original fallback intact if there is no usable preview or explicit head. */
export function rewritePreviewHead(
	shell: string,
	input: Preview | undefined,
	site: PreviewSite
): string {
	const tags = input && renderPreviewHead(input, site);
	if (!tags) return shell;
	let start = -1;
	let result = '';
	for (const m of shell.matchAll(token)) {
		const name = (m[1] ?? m[2])?.toLowerCase();
		if (start < 0) {
			if (name === 'head') start = 0;
		} else if (name === '/head') {
			return result + shell.slice(start, m.index) + tags + shell.slice(m.index);
		} else if (managed(m[0], name)) {
			result += shell.slice(start, m.index);
			start = m.index + m[0].length;
		}
	}
	return shell;
}
