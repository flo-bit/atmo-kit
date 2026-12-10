import type { LinkEmbed, LinkEmbedLoadOptions } from '../embeds/types.js';
import { readTangledLink, type TangledLinkData } from './api.js';
import { parseTangledLink, type TangledLink } from './links.js';
import type { RecordWriter, TangledHosts } from './types.js';

export type TangledLinkEmbedOptions = {
	/** For the reads in the browser. Defaults to the global `fetch`. */
	fetch?: typeof fetch;
	/**
	 * With `viewer`, adds a Star button to repository cards, writing with it. Leave both out
	 * while nobody is signed in.
	 */
	write?: RecordWriter;
	/** The signed-in account's DID. The Star button needs it to know an earlier star. */
	viewer?: string;
	/**
	 * Knots and PDSes viewers' browsers may contact before a click: a commit by a short hash
	 * needs its repository's knot, a snippet its author's PDS. Defaults to `'tangled'`, those
	 * Tangled and Bluesky run; a link that needs another shows a Load button. On the server
	 * (`loadLinkEmbedData`), any public host is read.
	 */
	hosts?: TangledHosts;
	/** How long a read may take, in milliseconds. Defaults to 3000. */
	timeout?: number;
};

type Kind = TangledLink['kind'];
export type TangledLinkEmbedRef<K extends Kind = Kind> = {
	link: Extract<TangledLink, { kind: K }>;
	options: TangledLinkEmbedOptions;
};

/** What each kind of embed is called, e.g. in "Load commit". */
export const embedLabels: Record<Kind, string> = {
	repo: 'repository',
	issue: 'issue',
	pull: 'pull request',
	commit: 'commit',
	file: 'code',
	snippet: 'code snippet'
};

// One function per kind, so that each component is loaded once, and only when used.
const components = {
	repo: () => import('./embeds/RepoEmbed.svelte'),
	issue: () => import('./embeds/IssueEmbed.svelte'),
	commit: () => import('./embeds/CommitEmbed.svelte'),
	file: () => import('./embeds/FileEmbed.svelte'),
	snippet: () => import('./embeds/SnippetEmbed.svelte')
};

/** What is sent with a page: an issue's text is left out, as the card does not show it. */
function sent<T>(value: T): T {
	if (value && typeof value === 'object' && 'body' in value && 'kind' in value) {
		const rest = { ...value };
		delete (rest as { body?: unknown }).body;
		return rest;
	}
	return value;
}

function embed<K extends Kind>(
	kind: K,
	load: LinkEmbed['load'],
	options: TangledLinkEmbedOptions
): LinkEmbed<TangledLinkEmbedRef<K>, TangledLinkData[K]> {
	return {
		id: `tangled-${kind}`,
		label: embedLabels[kind],
		match(url) {
			const link = parseTangledLink(url);
			return link?.kind === kind
				? { link: link as Extract<TangledLink, { kind: K }>, options }
				: null;
		},
		load,
		data: async (ref, { fetch, signal }: LinkEmbedLoadOptions) =>
			sent(
				await readTangledLink(ref.link, {
					fetch: fetch ?? options.fetch,
					signal,
					timeout: options.timeout,
					// The app's own server may read from any host; browsers ask first.
					hosts: typeof window === 'undefined' ? 'any' : options.hosts
				})
			)
	};
}

/**
 * Links to Tangled shown as cards: repositories (`tangled-repo`), issues (`tangled-issue`),
 * pull requests (`tangled-pull`), commits (`tangled-commit`), lines of a file
 * (`tangled-file`) and snippets (`tangled-snippet`). Each loads when it is shown and stays the
 * ordinary link while loading and when there is nothing to show.
 */
export function tangledLinkEmbeds(options: TangledLinkEmbedOptions = {}): LinkEmbed[] {
	return [
		embed('repo', components.repo, options),
		embed('issue', components.issue, options),
		embed('pull', components.issue, options),
		embed('commit', components.commit, options),
		embed('file', components.file, options),
		embed('snippet', components.snippet, options)
	];
}
