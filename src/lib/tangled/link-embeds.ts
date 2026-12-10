import type { LinkEmbed, LinkEmbedLoadOptions } from '../embeds/types.js';
import { readTangledLink, type TangledLinkData } from './api.js';
import { parseTangledLink, type TangledLink } from './links.js';
import type { RecordWriter } from './types.js';

export type TangledLinkEmbedOptions = {
	/** For the reads in the browser. Defaults to the global `fetch`. */
	fetch?: typeof fetch;
	/** Adds a Star button to repository cards, writing with it. */
	write?: RecordWriter;
	/** The signed-in account's DID, so the Star button knows an earlier star. */
	viewer?: string;
};

type Kind = TangledLink['kind'];
export type TangledLinkEmbedRef<K extends Kind = Kind> = {
	link: Extract<TangledLink, { kind: K }>;
	options: TangledLinkEmbedOptions;
};

// One function per kind, so that each component is loaded once, and only when used.
const components = {
	repo: () => import('./embeds/RepoEmbed.svelte'),
	issue: () => import('./embeds/IssueEmbed.svelte'),
	commit: () => import('./embeds/CommitEmbed.svelte'),
	file: () => import('./embeds/FileEmbed.svelte'),
	snippet: () => import('./embeds/SnippetEmbed.svelte')
};

function embed<K extends Kind>(
	kind: K,
	label: string,
	load: LinkEmbed['load'],
	options: TangledLinkEmbedOptions
): LinkEmbed<TangledLinkEmbedRef<K>, TangledLinkData[K]> {
	return {
		id: `tangled-${kind}`,
		label,
		match(url) {
			const link = parseTangledLink(url);
			return link?.kind === kind
				? { link: link as Extract<TangledLink, { kind: K }>, options }
				: null;
		},
		load,
		data: (ref, { fetch, signal }: LinkEmbedLoadOptions) =>
			readTangledLink(ref.link, { fetch: fetch ?? options.fetch, signal })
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
		embed('repo', 'repository', components.repo, options),
		embed('issue', 'issue', components.issue, options),
		embed('pull', 'pull request', components.issue, options),
		embed('commit', 'commit', components.commit, options),
		embed('file', 'code', components.file, options),
		embed('snippet', 'code snippet', components.snippet, options)
	];
}
