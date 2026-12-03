import type { Component, Snippet } from 'svelte';
import type { AtUriParts } from '../richtext/document.js';
import type { PreferredSocialClient } from '../social/preferred-client.js';

export type { AtUriParts };

export type LinkEmbedProps<Ref = unknown, Data = unknown> = {
	/** The link, or the at-URI or other target for an embed matched by `matchAtUri` or `matchTarget`. */
	url: string;
	/** What `match` extracted from the link. */
	ref: Ref;
	/**
	 * What the embed's `data` loaded ahead, e.g. on the server: show it right away instead of
	 * loading. `null` means there is nothing to show; `undefined` that nothing was loaded.
	 */
	data?: Data | null;
	/** The ordinary link. Render it until the content has loaded and whenever it can't be shown. */
	fallback: Snippet;
	socialClient?: PreferredSocialClient | null;
	/**
	 * The app asked that nothing load before a click (`clickToLoad`), as it applies to this
	 * embed. Embeds that are not put behind a load button leave out third-party pictures then.
	 */
	clickToLoad?: boolean;
	/** Space is tight here, as in a chat: an embed with a compact form (`compactHeight`) uses it. */
	compact?: boolean;
	/** The DID of the account that wrote the text the link is in, for the embed's moderation. */
	by?: string;
};

/**
 * A richer rendering for links to a particular kind of page or record. Matching uses the URL
 * alone and performs no network IO, so it is safe on the server and for untrusted text.
 */
export type LinkEmbedLoadOptions = {
	fetch?: typeof fetch;
	signal?: AbortSignal;
	/** The DID of the account that wrote the text, when the place says: for moderation. */
	by?: string;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- lists mix embeds with different refs
export type LinkEmbed<Ref = any, Data = any> = {
	id: string;
	/** Names the content in a load button, e.g. "Bluesky post". */
	label: string;
	/** Trusted app-owned code. Return a reference when this embed can render the link, otherwise null. */
	match: (url: URL) => Ref | null;
	/**
	 * Also show a line that is nothing but an at-URI (`at://<authority>/<collection>/<rkey>`),
	 * which is text and not a link. Called with its parts; return a reference, or null. Syntax
	 * only, no IO. Embeds without it never see at-URIs, and such a line stays text.
	 */
	matchAtUri?: (uri: AtUriParts) => Ref | null;
	/**
	 * Also show a line that is nothing but another destination that is not HTTP(S), such as a
	 * Spaces record URI (`at:space/…`) or an at-URI `matchAtUri` did not take, written as text
	 * or as a link labeled with itself. Called with it as written; return a reference, or null.
	 * Syntax only, no IO. `javascript:`, `data:` and the like never reach it.
	 */
	matchTarget?: (url: string) => Ref | null;
	/** Loaded on first use, so an embed costs nothing until one is on screen. */
	load: () => Promise<{ default: Component<LinkEmbedProps<Ref, Data>> }>;
	/**
	 * What the component shows, as plain data that can be sent with a page. With it, a server
	 * can load an embed ahead (`loadLinkEmbedData`) so that it does not appear after the page.
	 * Resolve to `null` when there is nothing to show; throw when it could not be found out.
	 */
	data?: (ref: Ref, options: LinkEmbedLoadOptions) => Promise<Data | null>;
	/**
	 * When the embed contacts other servers: as soon as it is shown (the default), or only
	 * after its own play or load button is clicked, as video players do. With `'click'`,
	 * `data` is not loaded ahead either. `'app'`: before its own button it shows only what
	 * `data` loaded, from the app's own servers, so it is loaded ahead and never put behind a
	 * load button; with `clickToLoad` the component should leave out third-party pictures.
	 */
	requests?: 'mount' | 'click' | 'app';
	/**
	 * The height in pixels of the embed's compact form (`LinkEmbedProps.compact`), when it has
	 * one. A chat keeps that room while such an embed loads, and shows one for each such link in
	 * a message, not only for the first link.
	 */
	compactHeight?: number;
};

export type LinkEmbedOptions = {
	/** Ordered; the first match wins. Defaults to `defaultLinkEmbeds`. */
	embeds?: readonly LinkEmbed[];
	/**
	 * Put embeds that load on mount behind a load button. Embeds with their own play button
	 * are never gated twice.
	 */
	clickToLoad?: boolean | ((embed: LinkEmbed) => boolean);
};
