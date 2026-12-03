import type { LanguageFn } from 'highlight.js';

export type { LanguageFn };

/** A language code blocks can be highlighted in: a highlight.js grammar, loaded when needed. */
export type CodeLanguage = {
	/** highlight.js name, written as the fence's info string when chosen. */
	name: string;
	/** Shown in the language menu. */
	label: string;
	/** Other names a fence may give it (`js`, `ts`, …). */
	aliases?: readonly string[];
	/** The grammar, e.g. `() => import('highlight.js/lib/languages/elixir')`. */
	load: () => Promise<{ default: LanguageFn }>;
	/** Tried when a block names no language. Keep this set small: each one costs time. */
	auto?: boolean;
};

/** Fence names for text that is not highlighted. */
export const PLAIN_CODE = ['text', 'plaintext', 'txt', 'plain'] as const;

/**
 * The languages Kit highlights by default: highlight.js's common set, with the names other
 * editors give them (Shiki's, as Leaflet writes). Each grammar is a chunk of its own.
 */
export const CODE_LANGUAGES: readonly CodeLanguage[] = [
	{
		name: 'bash',
		label: 'Bash',
		aliases: ['sh', 'zsh', 'shellscript'],
		auto: true,
		load: () => import('highlight.js/lib/languages/bash')
	},
	{
		name: 'c',
		label: 'C',
		aliases: ['h'],
		auto: true,
		load: () => import('highlight.js/lib/languages/c')
	},
	{
		name: 'cpp',
		label: 'C++',
		aliases: ['cc', 'c++', 'hpp', 'cxx'],
		auto: true,
		load: () => import('highlight.js/lib/languages/cpp')
	},
	{
		name: 'csharp',
		label: 'C#',
		aliases: ['cs', 'c#'],
		load: () => import('highlight.js/lib/languages/csharp')
	},
	{ name: 'css', label: 'CSS', auto: true, load: () => import('highlight.js/lib/languages/css') },
	{
		name: 'diff',
		label: 'Diff',
		aliases: ['patch'],
		auto: true,
		load: () => import('highlight.js/lib/languages/diff')
	},
	{
		name: 'dockerfile',
		label: 'Dockerfile',
		aliases: ['docker'],
		load: () => import('highlight.js/lib/languages/dockerfile')
	},
	{
		name: 'go',
		label: 'Go',
		aliases: ['golang'],
		auto: true,
		load: () => import('highlight.js/lib/languages/go')
	},
	{
		name: 'graphql',
		label: 'GraphQL',
		aliases: ['gql'],
		load: () => import('highlight.js/lib/languages/graphql')
	},
	{
		name: 'xml',
		label: 'HTML, XML',
		aliases: ['html', 'xhtml', 'svg', 'svelte', 'vue', 'plist'],
		auto: true,
		load: () => import('highlight.js/lib/languages/xml')
	},
	{
		name: 'java',
		label: 'Java',
		aliases: ['jsp'],
		auto: true,
		load: () => import('highlight.js/lib/languages/java')
	},
	{
		name: 'javascript',
		label: 'JavaScript',
		aliases: ['js', 'jsx', 'mjs', 'cjs'],
		auto: true,
		load: () => import('highlight.js/lib/languages/javascript')
	},
	{
		name: 'json',
		label: 'JSON',
		aliases: ['jsonc', 'json5'],
		auto: true,
		load: () => import('highlight.js/lib/languages/json')
	},
	{
		name: 'kotlin',
		label: 'Kotlin',
		aliases: ['kt', 'kts'],
		load: () => import('highlight.js/lib/languages/kotlin')
	},
	{ name: 'less', label: 'Less', load: () => import('highlight.js/lib/languages/less') },
	{ name: 'lua', label: 'Lua', load: () => import('highlight.js/lib/languages/lua') },
	{
		name: 'makefile',
		label: 'Makefile',
		aliases: ['mk', 'make'],
		load: () => import('highlight.js/lib/languages/makefile')
	},
	{
		name: 'markdown',
		label: 'Markdown',
		aliases: ['md'],
		load: () => import('highlight.js/lib/languages/markdown')
	},
	{
		name: 'objectivec',
		label: 'Objective-C',
		aliases: ['objc', 'mm'],
		load: () => import('highlight.js/lib/languages/objectivec')
	},
	{
		name: 'perl',
		label: 'Perl',
		aliases: ['pl'],
		load: () => import('highlight.js/lib/languages/perl')
	},
	{ name: 'php', label: 'PHP', load: () => import('highlight.js/lib/languages/php') },
	{
		name: 'python',
		label: 'Python',
		aliases: ['py'],
		auto: true,
		load: () => import('highlight.js/lib/languages/python')
	},
	{ name: 'r', label: 'R', load: () => import('highlight.js/lib/languages/r') },
	{
		name: 'ruby',
		label: 'Ruby',
		aliases: ['rb'],
		load: () => import('highlight.js/lib/languages/ruby')
	},
	{
		name: 'rust',
		label: 'Rust',
		aliases: ['rs'],
		auto: true,
		load: () => import('highlight.js/lib/languages/rust')
	},
	{ name: 'scss', label: 'SCSS', load: () => import('highlight.js/lib/languages/scss') },
	{
		name: 'shell',
		label: 'Shell session',
		aliases: ['console', 'shellsession'],
		load: () => import('highlight.js/lib/languages/shell')
	},
	{ name: 'sql', label: 'SQL', auto: true, load: () => import('highlight.js/lib/languages/sql') },
	{ name: 'swift', label: 'Swift', load: () => import('highlight.js/lib/languages/swift') },
	{
		name: 'ini',
		label: 'TOML, INI',
		aliases: ['toml'],
		load: () => import('highlight.js/lib/languages/ini')
	},
	{
		name: 'typescript',
		label: 'TypeScript',
		aliases: ['ts', 'tsx', 'mts', 'cts', 'ts-tags'],
		auto: true,
		load: () => import('highlight.js/lib/languages/typescript')
	},
	{
		name: 'yaml',
		label: 'YAML',
		aliases: ['yml'],
		auto: true,
		load: () => import('highlight.js/lib/languages/yaml')
	}
];

/** The defaults, with an app's languages first so that they win over a default of the same name. */
export function codeLanguages(extra?: readonly CodeLanguage[] | null): readonly CodeLanguage[] {
	if (!extra?.length) return CODE_LANGUAGES;
	const names = new Set(extra.map((language) => language.name));
	return [...extra, ...CODE_LANGUAGES.filter((language) => !names.has(language.name))];
}

/** The first word of a fence's info string, lowercase: ```` ```ts title="a.ts" ```` is `ts`. */
export function fenceLanguage(info: unknown): string {
	return typeof info === 'string' ? (info.trim().split(/\s/, 1)[0] ?? '').toLowerCase() : '';
}

/**
 * How a block with this info string is highlighted: `'auto'` when it names no language,
 * `undefined` for plain text and languages not in `languages`, otherwise the language.
 */
export function resolveCodeLanguage(
	info: unknown,
	languages: readonly CodeLanguage[] = CODE_LANGUAGES
): CodeLanguage | 'auto' | undefined {
	const name = fenceLanguage(info);
	if (!name) return 'auto';
	return languages.find(
		(language) =>
			language.name.toLowerCase() === name ||
			language.aliases?.some((alias) => alias.toLowerCase() === name)
	);
}
