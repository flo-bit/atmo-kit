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
	match: readonly string[] | ((url: string) => boolean);
	/**
	 * Where such a link leads in this app, e.g. its own route. Only what this returns becomes an
	 * `href`, and only when it passes `safeLinkHref` (a path, `#…`, HTTP(S), `mailto:`, `tel:`).
	 * Without it, or when it returns nothing, the link is shown without one.
	 */
	href?: (url: string) => string | undefined;
	/** Renders such a link in a sentence when reading, e.g. as a chip. */
	component?: Component<LinkTargetProps>;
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

/** Whether `url` is a destination `targets` keeps: a `bareTarget`, exactly, that the app matches. */
export function isLinkTarget(url: unknown, targets: LinkTargets | null | undefined): url is string {
	if (!targets || typeof url !== 'string' || bareTarget(url) !== url) return false;
	const scheme = schemeOf(url)!;
	try {
		return typeof targets.match === 'function'
			? targets.match(url) === true
			: targets.match.some((item) => item.toLowerCase() === scheme);
	} catch {
		return false;
	}
}

/** A link destination to keep: HTTP(S), or a target the app allows. */
export function keptLink(
	url: unknown,
	targets: LinkTargets | null | undefined
): string | undefined {
	return safeHttpUrl(url) ?? (isLinkTarget(url, targets) ? url : undefined);
}

/** Where an allowed target leads: what the app's `href` returns, if it is a safe link. */
export function linkTargetHref(
	url: unknown,
	targets: LinkTargets | null | undefined
): string | undefined {
	if (!isLinkTarget(url, targets)) return undefined;
	try {
		return safeLinkHref(targets!.href?.(url));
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
