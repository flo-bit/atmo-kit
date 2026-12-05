import { isActorIdentifier, isDid, isHandle, isNsid, isRecordKey } from '@atcute/lexicons/syntax';
import { socialHashtagUrl, socialProfileUrl } from '../social/urls.js';
import type { PreferredSocialClient } from '../social/preferred-client.js';
import { safeHttpUrl as safeWebUrl } from '../urls.js';
import { bareTarget, linkTargetHref, type LinkTargets } from './link-targets.js';

// Backwards-compatible export for existing richtext and social consumers.
export { safeWebUrl };

/**
 * Parsed rich text. It is plain JSON, so it can be produced on the server and sent in page
 * data. Renderers still treat it as untrusted and validate every node and destination.
 */
export type RichTextDocument = {
	version: 1;
	/** Plain-text documents preserve whitespace; Markdown documents use explicit breaks. */
	markdown: boolean;
	children: RichTextBlock[];
	/**
	 * From `parseMarkdown`: `false` when the parser gave up on part of the text, which
	 * `fallbacks` lists. Absent when it read everything.
	 */
	complete?: false;
	fallbacks?: MarkdownFallback[];
	/**
	 * From `parseMarkdown` with `keepLineEndings`: the text's line endings were `\r\n`. It was
	 * read with `\n`, and `richTextToMarkdown` writes `\r\n` again.
	 */
	lineEnding?: '\r\n';
};

/**
 * Why `parseMarkdown` did not read part of a text as written:
 *
 * - `length`, `delimiters`, `containers`, `indent`: past a whole-page limit (too long, too many
 *   `*` `_` `~` `[`, a line with too many quote and list markers, a list indented too far); the
 *   whole text is plain text.
 * - `depth`: nested deeper than the parser goes; that part is its source, as text.
 * - `tableCells`: past the cells a document may have; that table is its source, as text.
 * - `link`: a link whose destination is not kept (`javascript:`, or one the app did not allow),
 *   a link inside a link, or one without a label; its label is kept as text.
 * - `linkTitle`: a link's title (`[a](b "title")`), which is not kept.
 * - `image`: an image left out or shown as a link (not directly in a paragraph, a destination
 *   that is not kept, or any image outside article Markdown), or one with text around it in its
 *   paragraph, which becomes a block of its own.
 * - `footnote`: a footnote whose label is not kept (over 100 characters, or with `^`).
 * - `definition`: a reference definition nothing uses, or a second one for the same label.
 * - `codeMeta`: no longer reported; what follows a code block's language is kept as `meta`.
 * - `frontMatter`: `---` … `---` (or `+++`) at the start, read as a rule and a heading. Not
 *   with `keepFrontMatter`, which keeps it.
 * - `lineEndings`: `\r\n` or `\r`; written back as `\n`, with the `\r` left in the text. With
 *   `keepLineEndings`, only for a text that mixes them.
 * - `html`: raw HTML, shown as text. Not with `keepHtml`, which keeps it.
 * - `unsupported`: other syntax shown as written.
 * - `editor`: only from `RichTextEditor`: the editor would write the document differently.
 */
export type MarkdownFallbackReason =
	| 'length'
	| 'delimiters'
	| 'containers'
	| 'indent'
	| 'depth'
	| 'tableCells'
	| 'link'
	| 'linkTitle'
	| 'image'
	| 'footnote'
	| 'definition'
	| 'codeMeta'
	| 'frontMatter'
	| 'lineEndings'
	| 'html'
	| 'unsupported'
	| 'editor';

/**
 * One place `parseMarkdown` gave up; `offset` is where in the text it starts, when known. At
 * most 100 are listed, besides the first of each reason.
 */
export type MarkdownFallback = { reason: MarkdownFallbackReason; offset?: number };

export type RichTextBlock =
	| { type: 'paragraph'; children: RichTextInline[] }
	| { type: 'heading'; depth: 1 | 2 | 3 | 4 | 5 | 6; children: RichTextInline[] }
	/** Article Markdown only: with `callout`, a quote that began with `[!NOTE]` or the like. */
	| { type: 'blockquote'; children: RichTextBlock[]; callout?: RichTextCallout }
	| {
			type: 'list';
			ordered: boolean;
			start?: number;
			items: RichTextBlock[][];
			/** Article Markdown only: per item, whether a task is done; `null` for an ordinary item. */
			checked?: (boolean | null)[];
	  }
	| {
			type: 'codeBlock';
			value: string;
			/** The first word of the fence's info string. */
			lang?: string;
			/**
			 * The rest of the info string after `lang` (```` ```js title="a.js" {1,3} ````), as
			 * written, and written back with it. Not shown when reading.
			 */
			meta?: string;
	  }
	| { type: 'thematicBreak' }
	/** Article Markdown only. `url` is HTTP(S) or a destination the app allowed. */
	| { type: 'image'; url: string; alt?: string; title?: string }
	/** Article Markdown only. The first row is the header; every row has a cell per column. */
	| { type: 'table'; align: RichTextAlign[]; rows: RichTextInline[][][] }
	/** Article Markdown only. TeX source of a displayed formula. */
	| { type: 'math'; value: string }
	/** Article Markdown only. Shown at the end of the text, not where it was written. */
	| { type: 'footnoteDefinition'; id: string; children: RichTextBlock[] }
	/**
	 * With `keepHtml`: raw HTML as written, never inserted as HTML by the kit. `RichText` shows
	 * its source unless the app renders it (`html`).
	 */
	| {
			type: 'html';
			value: string;
			/** No empty line before it: it follows the block before on the next line. */
			tightBefore?: true;
			/** No empty line after it, as after a comment that ends on its line. */
			tightAfter?: true;
	  }
	/**
	 * With `keepFrontMatter`: `---` … `---` (or `+++` … `+++`) at the start of the text, as
	 * written, fences included. Only ever the first block of a document; `tightAfter` when the
	 * text follows on the next line.
	 */
	| { type: 'frontMatter'; value: string; tightAfter?: true };

export type RichTextAlign = 'left' | 'center' | 'right' | null;

/** The kinds of callout, as GitHub has them: `> [!NOTE]` and so on. */
export const CALLOUTS = ['note', 'tip', 'important', 'warning', 'caution'] as const;
export type RichTextCallout = (typeof CALLOUTS)[number];

export function isCallout(value: unknown): value is RichTextCallout {
	return CALLOUTS.includes(value as RichTextCallout);
}

export type RichTextInline =
	| { type: 'text'; value: string }
	| { type: 'break' }
	| { type: 'strong' | 'emphasis' | 'delete'; children: RichTextInline[] }
	/** Article Markdown only: `==marked==` text. */
	| { type: 'highlight'; children: RichTextInline[] }
	| { type: 'code'; value: string }
	/** Article Markdown only. TeX source of a formula in the line. */
	| { type: 'math'; value: string }
	/** Article Markdown only. Refers to the `footnoteDefinition` with the same id. */
	| { type: 'footnoteReference'; id: string }
	| { type: 'link'; url: string; children: RichTextInline[] }
	/** A DID from a facet, or a handle detected in unfaceted text. */
	| { type: 'mention'; actor: string; text: string }
	| { type: 'tag'; tag: string; text: string }
	/** With `keepHtml`: an HTML tag or comment in a line, as written; see the block. */
	| { type: 'html'; value: string };

export type RichTextLinkOptions = {
	socialClient?: PreferredSocialClient | null;
	/** App-owned mention destination; defaults to the selected social client. */
	mentionUrl?: (identifier: string) => string;
	/**
	 * Link destinations besides HTTP(S) the text keeps, e.g. at-URIs of the app's records, and
	 * where they lead. Pass the same to the parser. See `LinkTargets`.
	 */
	linkTargets?: LinkTargets;
};

/** Only app-relative paths or HTTP(S), including for app-owned mention callbacks. */
export function mentionHref(actor: unknown, options: RichTextLinkOptions): string | undefined {
	if (typeof actor !== 'string' || !isActorIdentifier(actor)) return undefined;
	const href = options.mentionUrl?.(actor) ?? socialProfileUrl(actor, options.socialClient);
	if (
		typeof href !== 'string' ||
		Array.from(href).some(
			(char) => char === '\\' || char.charCodeAt(0) <= 0x20 || char.charCodeAt(0) === 0x7f
		)
	)
		return undefined;
	if (href.startsWith('/') && !href.startsWith('//')) return href;
	return safeWebUrl(href);
}

export function tagHref(tag: unknown, options: RichTextLinkOptions): string | undefined {
	if (typeof tag !== 'string' || !tag) return undefined;
	try {
		return socialHashtagUrl(tag, options.socialClient);
	} catch {
		// Lone surrogates cannot be URI-encoded.
		return undefined;
	}
}

/** Validated destination of a link, mention or tag node; undefined for anything else. */
export function inlineHref(node: unknown, options: RichTextLinkOptions): string | undefined {
	if (node === null || typeof node !== 'object') return undefined;
	const value = node as Record<string, unknown>;
	if (value.type === 'link')
		return safeWebUrl(value.url) ?? linkTargetHref(value.url, options.linkTargets);
	if (value.type === 'mention') return mentionHref(value.actor, options);
	if (value.type === 'tag') return tagHref(value.tag, options);
}

function nodes(value: unknown): Record<string, unknown>[] {
	return Array.isArray(value)
		? value.filter((node) => node !== null && typeof node === 'object')
		: [];
}

function string(value: unknown): string {
	return typeof value === 'string' ? value : '';
}

export type ParagraphPart = { children: Record<string, unknown>[]; embed?: string };

export type ParagraphPartsOptions = {
	/**
	 * Also offer a line that is nothing but an at-URI to `isEmbed`, or another destination that
	 * is not HTTP(S) (an app's link target, as text or as a link labeled with itself). Only for
	 * predicates that expect them, such as one built on `resolveLinkEmbed`; others are given
	 * URLs alone.
	 */
	atUri?: boolean;
};

/**
 * Whether a link's label is its own destination, as for a pasted or detected URL. Clients also
 * shorten such labels (`example.com/a-long-pa…`) and drop the scheme.
 */
export function isBareLink(link: Record<string, unknown>): boolean {
	const label = nodes(link.children);
	const url = safeWebUrl(link.url);
	if (!url || label.length !== 1 || label[0].type !== 'text') return false;
	const text = string(label[0].value).trim();
	if (!text || /\s/.test(text)) return false;
	if (text === link.url || safeWebUrl(text) === url) return true;
	if (/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^https?:\/\//i.test(text)) return false;
	const shortened = text.replace(/^https?:\/\//i, '').replace(/(?:…|\.\.\.)$/, '');
	const target = url.replace(/^https?:\/\//i, '');
	return shortened.includes('.') && shortened.length >= 4 && shortened !== text
		? target.startsWith(shortened) || safeWebUrl(`https://${shortened}`) === url
		: safeWebUrl(`https://${text}`) === url;
}

/** A link to a destination that is not HTTP(S), labeled with that destination itself. */
function isBareTarget(link: Record<string, unknown>): boolean {
	const label = nodes(link.children);
	return (
		!!bareTarget(link.url) &&
		label.length === 1 &&
		label[0].type === 'text' &&
		string(label[0].value).trim() === link.url
	);
}

/** The parts of a bare at-URI, `at://<authority>/<collection>/<rkey>`. */
export type AtUriParts = { uri: string; authority: string; collection: string; rkey: string };

/**
 * The parts of text that is nothing but an at-URI to a record (`at://<did or handle>/<nsid>/<rkey>`,
 * no query or fragment), e.g. a line on its own; undefined for anything else. The syntax of each
 * part is checked; a handle is not resolved, and a DID need not be one an app accepts.
 */
export function atUriParts(text: unknown): AtUriParts | undefined {
	if (typeof text !== 'string') return undefined;
	const trimmed = text.trim();
	if (trimmed.length > 2048 || !trimmed.startsWith('at://')) return undefined;
	const parts = trimmed.slice(5).split('/');
	if (parts.length !== 3) return undefined;
	const [authority, collection, rkey] = parts;
	if (!(isDid(authority) || isHandle(authority)) || !isNsid(collection) || !isRecordKey(rkey))
		return undefined;
	return { uri: `at://${authority}/${collection}/${rkey}`, authority, collection, rkey };
}

/** Text that is nothing but an at-URI to a record, as that URI; see `atUriParts`. */
export function isBareAtUri(text: unknown): string | undefined {
	return atUriParts(text)?.uri;
}

/** Plain text keeps its newlines inside text nodes; make them explicit breaks. */
export function lineBreaks(children: unknown): Record<string, unknown>[] {
	return nodes(children).flatMap((node) =>
		node.type === 'text' && string(node.value).includes('\n')
			? string(node.value)
					.split('\n')
					.flatMap((value, index) => [
						...(index ? [{ type: 'break' }] : []),
						...(value ? [{ type: 'text', value }] : [])
					])
			: [node]
	);
}

/**
 * Split a paragraph into runs of lines, so that a bare link alone on its line can be shown as
 * an embed. Labeled links and links inside a sentence stay ordinary links. With `atUri`, a line
 * of plain text that is nothing but an at-URI is offered to `isEmbed` too; it stays text otherwise.
 */
export function paragraphParts(
	children: unknown,
	isEmbed?: (url: string) => boolean,
	options: ParagraphPartsOptions = {}
): ParagraphPart[] {
	const all = nodes(children);
	if (!isEmbed) return [{ children: all }];
	const parts: ParagraphPart[] = [];
	let run: ParagraphPart | undefined;
	for (let start = 0; start <= all.length; start++) {
		let end = start;
		while (end < all.length && all[end].type !== 'break') end++;
		const line = all.slice(start, end);
		const content = line.filter((node) => node.type !== 'text' || string(node.value).trim());
		const link = content.length === 1 && content[0].type === 'link' ? content[0] : undefined;
		const plain = content.length > 0 && line.every((node) => node.type === 'text');
		const text = plain ? line.map((node) => string(node.value)).join('') : '';
		const url =
			link && isBareLink(link)
				? safeWebUrl(link.url)
				: options.atUri && link && isBareTarget(link)
					? string(link.url)
					: options.atUri && plain
						? (isBareAtUri(text) ?? bareTarget(text))
						: undefined;
		if (url && isEmbed(url)) {
			parts.push({ children: line, embed: url });
			run = undefined;
		} else if (run) {
			run.children.push({ type: 'break' }, ...line);
		} else if (line.length || end < all.length) {
			parts.push((run = { children: line }));
		}
		start = end;
	}
	return parts;
}

/** The parts of a plain-text document: its lines, with those shown as embeds on their own. */
export function plainTextParts(
	document: { children?: unknown } | null | undefined,
	isEmbed?: (url: string) => boolean,
	options: ParagraphPartsOptions = {}
): ParagraphPart[] {
	return nodes(document?.children).flatMap((block) =>
		paragraphParts(lineBreaks(block.children), isEmbed, options)
	);
}

/** Blank lines next to an embed are already expressed by the space around it. */
export function trimBreaks(children: Record<string, unknown>[]): Record<string, unknown>[] {
	let start = 0;
	let end = children.length;
	while (start < end && children[start].type === 'break') start++;
	while (end > start && children[end - 1].type === 'break') end--;
	return children.slice(start, end);
}

/** Documents from the parser nest far less; deeper (tampered) nodes are cut off. */
export const MAX_RENDER_DEPTH = 32;

/** The source of HTML without its comments, which say nothing to a reader. */
export function htmlText(value: unknown): string {
	return string(value).replace(/<!--[^]*?(?:-->|$)/g, '');
}

/**
 * The text of any inline node, including kinds added in later versions: a break is `\n`, HTML
 * its source without comments, a footnote reference nothing. For an app's own plain text of a
 * line, so that it need not list every node type.
 */
export function inlineText(node: Record<string, unknown>, depth = 0): string {
	if (node.type === 'break') return '\n';
	if (node.type === 'html') return htmlText(node.value);
	if (depth > MAX_RENDER_DEPTH) return '';
	return (
		string(node.value) ||
		string(node.text) ||
		nodes(node.children)
			.map((child) => inlineText(child, depth + 1))
			.join('')
	);
}

function blockText(node: Record<string, unknown>, depth: number): string {
	if (depth > MAX_RENDER_DEPTH) return '';
	switch (node.type) {
		case 'list':
			return nodes(node.items)
				.map((item, index) => {
					const marker = node.ordered
						? `${(typeof node.start === 'number' ? node.start : 1) + index}. `
						: '- ';
					return marker + blocksText(item, '\n', depth + 1);
				})
				.join('\n');
		case 'blockquote':
			return blocksText(node.children, '\n\n', depth + 1);
		case 'thematicBreak':
		case 'frontMatter':
			return '';
		case 'html':
			return htmlText(node.value).trim();
		case 'codeBlock':
		case 'math':
			return string(node.value);
		case 'footnoteDefinition':
			return blocksText(node.children, '\n\n', depth + 1);
		case 'image':
			return string(node.alt);
		case 'table':
			return (Array.isArray(node.rows) ? node.rows : [])
				.map((row) =>
					(Array.isArray(row) ? row : [])
						.map((cell) =>
							nodes(cell)
								.map((child) => inlineText(child, depth + 1))
								.join('')
						)
						.join('\t')
				)
				.join('\n');
		default:
			return inlineText(node, depth);
	}
}

function blocksText(value: unknown, separator = '\n\n', depth = 0): string {
	return nodes(value)
		.map((block) => blockText(block, depth))
		.filter(Boolean)
		.join(separator);
}

export type Footnotes = {
	/** Ids in the order their notes are shown: by first reference, then the unreferenced. */
	order: string[];
	definitions: Map<string, Record<string, unknown>>;
	/** The first reference to each note, where its way back leads. */
	references: Map<string, Record<string, unknown>>;
};

/** The footnotes of a document, for renderers: definitions are shown together at the end. */
export function collectFootnotes(content: unknown): Footnotes {
	const definitions = new Map<string, Record<string, unknown>>();
	const referenced: string[] = [];
	const references = new Map<string, Record<string, unknown>>();
	const walk = (value: unknown, depth: number) => {
		if (depth > MAX_RENDER_DEPTH + 4 || value === null || typeof value !== 'object') return;
		if (Array.isArray(value)) return value.forEach((item) => walk(item, depth + 1));
		const node = value as Record<string, unknown>;
		const id = string(node.id);
		if (node.type === 'footnoteDefinition' && id && !definitions.has(id)) definitions.set(id, node);
		if (node.type === 'footnoteReference' && id && !referenced.includes(id)) {
			referenced.push(id);
			references.set(id, node);
		}
		walk(node.children, depth + 1);
		walk(node.items, depth + 1);
		walk(node.rows, depth + 1);
	};
	walk((content as { children?: unknown } | null)?.children, 0);
	const order = referenced.filter((id) => definitions.has(id));
	for (const id of definitions.keys()) if (!order.includes(id)) order.push(id);
	for (const id of references.keys()) if (!definitions.has(id)) references.delete(id);
	return { order, definitions, references };
}

/**
 * Readable text without Markdown syntax, for meta descriptions, previews and search. Kept HTML
 * is its source, without comments; front matter is left out.
 */
export function richTextToPlainText(content: RichTextDocument): string {
	return blocksText(content?.children);
}
