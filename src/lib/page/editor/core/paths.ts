/**
 * Page paths and the menu, as far as the save checks them (from Blento's `editor/pages.ts`).
 * E4d adds the rest of the page commands.
 *
 * Decision (E2): the reserved paths are atmo.page's, for every host. A site's canonical address
 * is on atmo.page (or a domain it serves), so a page at a path atmo.page routes itself could never
 * be reached there.
 */
import { isActorIdentifier } from '@atcute/lexicons/syntax';
import { isValidPath } from '../../format/validate.js';
import type { PageDocument, StoredPage } from '../../types/records.js';

type Data = Record<string, unknown>;
const SITE = 'page.atmo.site';
const PAGE = 'page.atmo.page';

const str = (value: unknown): string | undefined =>
	typeof value === 'string' && value.trim() !== '' ? value : undefined;

export const pageUri = (doc: Pick<PageDocument, 'did'>, rkey: string) =>
	`at://${doc.did}/${PAGE}/${rkey}`;
export const siteUri = (doc: Pick<PageDocument, 'did'>) => `at://${doc.did}/${SITE}/self`;
const rkeyOf = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);

export const isHome = (doc: PageDocument, page: StoredPage) =>
	String(doc.site.value.home) === pageUri(doc, page.rkey);

export const pathOf = (page: StoredPage): string | undefined => str(page.value.path);

/** A path with a parameter: an item page. */
export const isItemPath = (path: unknown): boolean =>
	typeof path === 'string' && path.split('/').some((part) => part.startsWith(':'));

export const isItemPage = (page: StoredPage) => isItemPath(page.value.path);

/**
 * First path segments atmo.page serves itself where a site lives at `/` (a custom domain or a
 * free subdomain). App routes win there, so a page at one of these could never be reached.
 */
export const RESERVED_SEGMENTS: ReadonlySet<string> = new Set([
	'p',
	'edit',
	'api',
	'login',
	'oauth',
	'oauth-client-metadata.json',
	'xrpc',
	'healthz',
	'.well-known',
	'_app',
	'og-new.png',
	'og-default.png',
	'og-default.svg',
	'refresh',
	'embed-test',
	'imprint',
	'privacy',
	'terms',
	'favicon.ico',
	'robots.txt',
	// Static folders.
	'atmo',
	'dino',
	'embed',
	'home'
]);

/** atmo.page's routes under an account (`/<handle>/edit`): taken wherever a site is served. */
const ACTOR_ROUTES: ReadonlySet<string> = new Set([
	'edit',
	'blog',
	'event',
	'refresh',
	'og-new.png',
	'.well-known'
]);

/**
 * atmo.page routes that shadow a page on a site's own domain, refused with everything under them:
 * the old blog and the event pages. Stored paths there are kept (`pageProblems`).
 */
const SHADOWED_PATHS: readonly { path: string; by: string }[] = [
	{ path: '/blog', by: 'the old blog pages' },
	{ path: '/event/create', by: 'the event pages' },
	{ path: '/event/r', by: 'the event pages' }
];

function shadowedBy(path: string) {
	const lower = path.toLowerCase();
	return SHADOWED_PATHS.find((entry) => lower === entry.path || lower.startsWith(`${entry.path}/`));
}

/** `about`, `/about/`, ` About ` → `/about`. Keeps parameters. */
export function cleanPath(input: string): string {
	const trimmed = input.trim().replace(/\s+/g, '-');
	const joined = `/${trimmed}`.replace(/\/{2,}/g, '/').replace(/\/+$/, '');
	return joined === '' ? '/' : joined;
}

/** A path for a title: `My Projects!` → `/my-projects`. */
export function slugify(title: string): string {
	const slug = title
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9._~-]+/g, '-')
		.replace(/^[-.]+|[-.]+$/g, '')
		.slice(0, 64);
	return slug ? `/${slug}` : '';
}

/** Two paths that route the same requests: parameter names do not matter. */
const shape = (path: string) =>
	path
		.split('/')
		.map((part) => (part.startsWith(':') ? ':' : part.toLowerCase()))
		.join('/');

export interface PathCheck {
	/** Why this path cannot be used; undefined when it can. */
	error?: string;
}

/** How the editor names a page. */
export function titleOf(doc: PageDocument, page: StoredPage): string {
	const title = str(page.value.title);
	if (title) return title;
	if (isHome(doc, page)) return 'Home';
	if (isItemPage(page)) return 'Post page';
	const path = pathOf(page);
	return path ? path.slice(1) : 'Untitled';
}

/**
 * Whether `path` can be the path of `page` (a page of `doc`, or a new one when undefined). The
 * format's grammar (`isValidPath`), no `.`/`..` segments, no reserved first segment, and no other
 * page at the same path. `item`: the page is an item page and its path needs one parameter.
 */
export function checkPath(
	doc: PageDocument,
	path: string,
	options: { page?: StoredPage; item?: boolean } = {}
): PathCheck {
	const { page, item = false } = options;
	if (path === '/') {
		return page && isHome(doc, page) ? {} : { error: 'That is the home page’s address.' };
	}
	if (path.length > 512) return { error: 'That address is too long.' };
	const segments = path.split('/').slice(1);
	if (
		!isValidPath(path) ||
		segments.some((part) => part === '.' || part === '..' || part === ':')
	) {
		return { error: 'Use letters, numbers, - . _ and ~, separated by /.' };
	}
	const params = segments.filter((part) => part.startsWith(':')).length;
	if (item && params !== 1) return { error: 'A post page’s address needs one :rkey part.' };
	if (!item && params) return { error: 'An address cannot contain “:”.' };
	if (segments[0].startsWith(':')) return { error: 'Start the address with a word, like /blog.' };
	const first = segments[0].toLowerCase();
	if (RESERVED_SEGMENTS.has(first)) return { error: `/${first} is taken by atmo.page.` };
	if (
		segments.length > 1 &&
		isActorIdentifier(segments[0]) &&
		ACTOR_ROUTES.has(segments[1].toLowerCase())
	) {
		return { error: `/${segments[0]}/${segments[1]} is taken by atmo.page.` };
	}
	const taken = doc.pages.find(
		(other) =>
			other.rkey !== page?.rkey &&
			!isHome(doc, other) &&
			typeof other.value.path === 'string' &&
			shape(other.value.path) === shape(path)
	);
	if (taken) return { error: `${titleOf(doc, taken)} is already at ${taken.value.path}.` };
	const shadowed = shadowedBy(path);
	if (shadowed) return { error: `${shadowed.path} is still taken by ${shadowed.by}.` };
	return {};
}

/**
 * Each page's path as loaded, by repository and record key: a stored path is never refused later,
 * only a changed one.
 *
 * Decision (E2): keyed by `did` and `rkey` rather than by page object (Blento's `WeakMap`), so it
 * holds across the immutable snapshots of the E4 editor.
 */
const loadedPaths = new Map<string, unknown>();
const pathKey = (doc: PageDocument, rkey: string) => `${doc.did} ${rkey}`;

export function markPaths(doc: PageDocument): void {
	for (const page of doc.pages) loadedPaths.set(pathKey(doc, page.rkey), page.value.path);
}

/**
 * Problems with the pages as they would be saved; empty when the site can be saved. Paths as they
 * were loaded (`markPaths`) are kept whatever they are: the renderer already copes with them.
 */
export function pageProblems(doc: PageDocument): string[] {
	const problems: string[] = [];
	for (const page of doc.pages) {
		if (isHome(doc, page)) continue;
		const path = page.value.path;
		const key = pathKey(doc, page.rkey);
		if (loadedPaths.has(key) && loadedPaths.get(key) === path) continue;
		// A page without a path is allowed by the format (not routable); the editor keeps it.
		if (path === undefined) continue;
		const { error } = checkPath(doc, String(path), { page, item: isItemPath(path) });
		if (error) problems.push(`${titleOf(doc, page)}: ${error}`);
	}
	return problems;
}

export interface NavEntry {
	label: string;
	uri: string;
}

/** `site.navigation` as stored (a copy); entries without a label or URI are dropped. */
export function navigationOf(doc: PageDocument): NavEntry[] {
	const items = Array.isArray(doc.site.value.navigation) ? doc.site.value.navigation : [];
	return (items as unknown as Data[]).flatMap((item) => {
		const label = typeof item.label === 'string' ? item.label : undefined;
		const uri = typeof item.uri === 'string' ? item.uri : undefined;
		return label !== undefined && uri !== undefined ? [{ ...item, label, uri }] : [];
	});
}

/** The page a navigation entry opens, if it is one of this site's. */
export function navPage(doc: PageDocument, item: NavEntry): StoredPage | undefined {
	if (!item.uri.startsWith(`at://${doc.did}/${PAGE}/`)) return undefined;
	return doc.pages.find((page) => page.rkey === rkeyOf(item.uri));
}

export function navigationProblems(doc: PageDocument): string[] {
	const problems: string[] = [];
	navigationOf(doc).forEach((item, index) => {
		if (!item.label.trim()) problems.push(`menu item ${index + 1} has no name`);
		if (item.uri.startsWith('at://') && !navPage(doc, item)) {
			problems.push(`menu item “${item.label}” opens a page that is gone`);
		}
	});
	return problems;
}
