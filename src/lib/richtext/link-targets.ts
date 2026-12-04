import type { Component, Snippet } from 'svelte';
import { safeHttpUrl, safeLinkHref } from '../urls.js';

/** What `LinkTargets.component` is given for a link in a sentence. */
export type LinkTargetProps = {
	/** The stored target, e.g. an at-URI. Never a web address by itself. */
	url: string;
	/** What `LinkTargets.href` returned for it, checked with `safeLinkHref`; may be undefined. */
	href?: string;
	/** The link's label as written. */
	children: Snippet;
};

/**
 * Link destinations besides HTTP(S) an app keeps, such as at-URIs of its own records. Without
 * it such links are text, as before. Pass the same object to the parser (`parseArticleText`,
 * `parseMarkdown`), to `RichText` and to `RichTextEditor`.
 */
export type LinkTargets = {
	/**
	 * Which destinations to keep: URI schemes (`['at']` keeps `at://…` and `at:space/…`), or a
	 * predicate. Syntax only, no IO. `javascript:`, `data:` and the like are never kept.
	 */
	match?: readonly string[] | ((url: string) => boolean);
	/**
	 * Where such a link leads in this app, e.g. its own route. Only what this returns becomes an
	 * `href`, and only when it passes `safeLinkHref` (a path, `#…`, HTTP(S), `mailto:`, `tel:`).
	 * Without it, or when it returns nothing, the link is shown without one.
	 */
	href?: (url: string) => string | undefined;
	/** Renders such a link in a sentence when reading, e.g. as a chip. */
	component?: Component<LinkTargetProps>;
	/**
	 * Where a relative link leads (`/docs`, `other.md`, `../a.md#b`, `#heading`, `?q=1`). Such
	 * links are always kept in the document and the Markdown; without this they are shown as
	 * text. Only what this returns becomes an `href`, and only when it passes `safeLinkHref`.
	 */
	relative?: (url: string) => string | undefined;
};

const NEVER = new Set(['javascript', 'vbscript', 'data', 'file', 'blob', 'filesystem', 'about']);
const SCHEME = /^([a-z][a-z0-9+.-]*):/i;

/** The scheme of a destination, lowercase, without the colon. */
function schemeOf(url: string): string | undefined {
	return SCHEME.exec(url)?.[1].toLowerCase();
}

/**
 * Text that could be a link target: one token with a scheme that is not HTTP(S) and not one
 * that runs or embeds content (`javascript:`, `data:`, …), without spaces or control
 * characters. Says nothing about whether an app keeps it; see `isLinkTarget`.
 */
export function bareTarget(text: unknown): string | undefined {
	if (typeof text !== 'string') return undefined;
	const url = text.trim();
	if (!url || url.length > 2048) return undefined;
	const scheme = schemeOf(url);
	if (!scheme || scheme === 'http' || scheme === 'https' || NEVER.has(scheme)) return undefined;
	for (const char of url) {
		const code = char.charCodeAt(0);
		if (char === '\\' || code <= 0x20 || (code >= 0x7f && code <= 0x9f) || /\s/u.test(char))
			return undefined;
	}
	return url;
}

/**
 * A relative reference, as written: a path, `#fragment` or `?query` without a scheme (`/docs`,
 * `other.md`, `../a.md#b`). Not one: anything with a scheme, a network path (`//host`, or with
 * a backslash, which browsers read as a slash), spaces at either end, and control, invisible or
 * format characters, which could hide a scheme. It is never an `href` by itself.
 */
export function relativeLink(url: unknown): string | undefined {
	if (typeof url !== 'string' || !url || url.length > 2048) return undefined;
	if (SCHEME.test(url) || url.startsWith('//') || url.includes('\\')) return undefined;
	// Percent-encoded slashes and backslashes at the start are a network path once decoded.
	if (/^(?:\/|%2f|%5c)(?:\/|%2f|%5c)/i.test(url)) return undefined;
	if (/^\s|\s$/u.test(url) || INVISIBLE.test(url)) return undefined;
	return url;
}

/** Control characters, and invisible or format ones (zero-width, bidi controls, BOM). */
const INVISIBLE =
	/\p{Cc}|\p{Cf}|\p{Variation_Selector}|[\u00ad\u115f\u1160\u3164\uffa0]|\u034f|\u17b4|\u17b5/u;

/** Whether `url` is a destination `targets` keeps: a `bareTarget`, exactly, that the app matches. */
export function isLinkTarget(url: unknown, targets: LinkTargets | null | undefined): url is string {
	if (!targets?.match || typeof url !== 'string' || bareTarget(url) !== url) return false;
	const scheme = schemeOf(url)!;
	try {
		return typeof targets.match === 'function'
			? targets.match(url) === true
			: targets.match.some((item) => typeof item === 'string' && item.toLowerCase() === scheme);
	} catch {
		return false;
	}
}

/** A link destination to keep: HTTP(S), a target the app allows, or a relative link. */
export function keptLink(
	url: unknown,
	targets: LinkTargets | null | undefined
): string | undefined {
	return safeHttpUrl(url) ?? (isLinkTarget(url, targets) ? url : relativeLink(url));
}

/** A kept destination that is not HTTP(S): an allowed target or a relative link. */
export function isKeptTarget(url: unknown, targets: LinkTargets | null | undefined): url is string {
	return isLinkTarget(url, targets) || (!safeHttpUrl(url) && relativeLink(url) === url);
}

/**
 * Where an allowed target or a relative link leads: what the app's `href` (or `relative`)
 * returns, if it is a safe link.
 */
export function linkTargetHref(
	url: unknown,
	targets: LinkTargets | null | undefined
): string | undefined {
	const resolve = isLinkTarget(url, targets)
		? targets!.href
		: relativeLink(url) === url
			? targets?.relative
			: undefined;
	if (!resolve) return undefined;
	try {
		return safeLinkHref(resolve(url as string));
	} catch {
		return undefined;
	}
}

/** Text that is nothing but an allowed target, e.g. a line on its own; undefined otherwise. */
export function bareLinkTarget(
	text: unknown,
	targets: LinkTargets | null | undefined
): string | undefined {
	const url = bareTarget(text);
	return url && isLinkTarget(url, targets) ? url : undefined;
}
