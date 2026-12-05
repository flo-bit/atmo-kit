import type {
	Blockquote,
	Definition,
	Image,
	ImageReference,
	Nodes,
	PhrasingContent,
	Root,
	RootContent,
	Text
} from 'mdast';
// The parser is bundled into the kit. Its packages' development builds need bundler setup in
// every app (they import CommonJS), and this is the same production build everywhere.
import { markdownTree } from './vendor/markdown-tree.js';
import {
	isCallout,
	safeWebUrl,
	type MarkdownFallback,
	type MarkdownFallbackReason,
	type RichTextAlign,
	type RichTextBlock,
	type RichTextCallout,
	type RichTextDocument,
	type RichTextInline
} from './document.js';
import { applyRanges, detectLinks, hasFacets, resolveFacets, type FacetRange } from './facets.js';
import { keptLink, relativeLink, type LinkTargets } from './link-targets.js';
import { parsePlainText, type PlainTextOptions } from './plain.js';

// Deeper nesting is shown as literal source instead of recursing further.
const MAX_DEPTH = 16;

// micromark slows down quadratically with nested containers (thousands of `>` or `- ` on a
// line take seconds) and grows with delimiter runs, so long, delimiter-heavy or deeply nested
// text is rendered as plain text instead. Real descriptions stay far below these limits.
const MAX_LENGTH = 10_000;
const MAX_DELIMITERS = 1_000;
const MAX_LINE_CONTAINERS = 8;
const MAX_LIST_INDENT = 32;
// Articles are written by their author and are much longer than descriptions.
const MAX_ARTICLE_LENGTH = 200_000;
const MAX_ARTICLE_DELIMITERS = 20_000;
// Every row of a table gets a cell per column, so a few short lines under a wide header stand
// for far more cells than they have characters. Tables beyond this many cells in one document
// are shown as their source.
const MAX_TABLE_CELLS = 20_000;

export type MarkdownOptions = PlainTextOptions & {
	/**
	 * Standard Markdown for long-form writing: a single newline wraps instead of breaking the
	 * line, images and tables are kept, and far longer text is parsed.
	 */
	article?: boolean;
	/**
	 * With `article`, image destinations to keep besides HTTP(S), e.g. an app's own scheme for
	 * uploaded files. Such a destination is kept as written; rendering it is up to the app.
	 */
	allowImage?: (url: string) => boolean;
	/**
	 * Link destinations to keep besides HTTP(S), such as at-URIs of the app's records. They are
	 * kept as written; without this, such links are text. See `LinkTargets`.
	 */
	linkTargets?: LinkTargets;
	/**
	 * Keep raw HTML, in blocks and in a line, as `html` nodes exactly as written, instead of
	 * showing it as text (`html` fallback). Kit never inserts it as HTML; see `RichText`'s `html`.
	 */
	keepHtml?: boolean;
	/** Keep front matter at the start (`---` … `---`, `+++` … `+++`) as a `frontMatter` block. */
	keepFrontMatter?: boolean;
	/**
	 * Read a text with `\r\n` line endings as `\n`, and have `richTextToMarkdown` write `\r\n`
	 * again (`lineEnding`). A text mixing line endings still falls back (`lineEndings`), and so
	 * does one with `facets`, whose offsets count the `\r`.
	 */
	keepLineEndings?: boolean;
};
const CONTAINER_RE = /[ \t]*(?:>|(?:[-*+]|\d{1,9}[.)])(?=[ \t]|$))/y;
const LIST_RE = /[ \t]*(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/y;

/** Which of the whole-page limits a text is past, if any; checked in linear time. */
export function markdownLimit(
	text: string,
	article: boolean
): { reason: MarkdownFallbackReason; offset: number } | undefined {
	if (text.length > (article ? MAX_ARTICLE_LENGTH : MAX_LENGTH))
		return { reason: 'length', offset: 0 };
	const maxDelimiters = article ? MAX_ARTICLE_DELIMITERS : MAX_DELIMITERS;
	let delimiters = 0;
	for (let index = 0; index < text.length; index++) {
		const char = text[index];
		if (
			(char === '*' || char === '_' || char === '~' || char === '[') &&
			++delimiters > maxDelimiters
		)
			return { reason: 'delimiters', offset: index };
	}
	let offset = 0;
	for (const line of text.split('\n')) {
		let containers = 0;
		CONTAINER_RE.lastIndex = 0;
		while (CONTAINER_RE.exec(line)) {
			if (++containers > MAX_LINE_CONTAINERS) return { reason: 'containers', offset };
		}
		const indent = /^[ \t]*/.exec(line)![0].replaceAll('\t', '    ').length;
		LIST_RE.lastIndex = 0;
		if (indent > MAX_LIST_INDENT && LIST_RE.test(line)) return { reason: 'indent', offset };
		offset += line.length + 1;
	}
	return undefined;
}

// The opening fence, then a key (`title: x`, `title = "x"`) on the very next line, or after
// `#` comment lines, as YAML and TOML front matter start; a rule followed by an empty line is a
// rule. Each fence is closed by its own kind (YAML also by `...`). A byte order mark before it
// is part of it.
export const FRONT_MATTER =
	/^\uFEFF?(?:---[ \t]*\r?\n(?:[ \t]*#[^\r\n]*\r?\n)*[ \t]*[\w"'-][^\r\n]*?:[^]*?\r?\n(?:---|\.\.\.)|\+\+\+[ \t]*\r?\n(?:[ \t]*#[^\r\n]*\r?\n)*[ \t]*[\w"'-][^\r\n]*?=[^]*?\r?\n\+\+\+)[ \t]*(?:\r?\n|$)/;

/**
 * What the text holds that Markdown does not keep: front matter (`---` … `---` at the start,
 * read as a rule and a heading) and line endings other than `\n`, which are written back as
 * `\n`, the `\r` kept in the text.
 */
function sourceFallbacks(text: string, keep: { frontMatter: boolean }): MarkdownFallback[] {
	const found: MarkdownFallback[] = [];
	if (!keep.frontMatter && FRONT_MATTER.test(text))
		found.push({ reason: 'frontMatter', offset: 0 });
	const carriage = text.indexOf('\r');
	if (carriage >= 0) found.push({ reason: 'lineEndings', offset: carriage });
	return found;
}

/** Whether every line of a text that has a `\r` ends with `\r\n`. */
function onlyCrlf(text: string): boolean {
	return !/[\r\n]/.test(text.replaceAll('\r\n', ''));
}

/** Whether Markdown parsing could be slow; checked in linear time. */
export function exceedsMarkdownLimits(text: string, article = false): boolean {
	return !!markdownLimit(text, article);
}

/** At most this many fallbacks are listed, besides the first of each reason. */
const MAX_FALLBACKS = 100;

type Context = {
	source: string;
	ranges: FacetRange[];
	detect: boolean;
	definitions: Map<string, Definition>;
	article: boolean;
	allowImage?: (url: string) => boolean;
	linkTargets?: LinkTargets;
	/** Table cells still to give out; see `MAX_TABLE_CELLS`. */
	cells: number;
	/** Identifiers of the definitions links and images refer to. */
	used: Set<string>;
	fallbacks: MarkdownFallback[];
	keepHtml: boolean;
	/** Added to offsets of fallbacks: where `source` starts in the text, after front matter. */
	shift: number;
};

/** Notes that part of the text was not read as written. */
function fellBack(context: Context, reason: MarkdownFallbackReason, node?: Nodes): void {
	if (
		context.fallbacks.length >= MAX_FALLBACKS &&
		context.fallbacks.some((fallback) => fallback.reason === reason)
	)
		return;
	const offset = node?.position?.start.offset;
	context.fallbacks.push(
		typeof offset === 'number' ? { reason, offset: offset + context.shift } : { reason }
	);
}

type ImageBlock = Extract<RichTextBlock, { type: 'image' }>;
/** Inline content of a paragraph, before its images are lifted out as blocks. */
type Phrase = RichTextInline | ImageBlock;

function literal(node: Nodes, context: Context): string {
	const start = node.position?.start.offset;
	const end = node.position?.end.offset;
	return start === undefined || end === undefined ? '' : context.source.slice(start, end);
}

/**
 * What follows the language in a fence's info string, as written (escapes and entities
 * included). The one space after the language is left out; other spacing is kept, so that
 * `lang`, a space unless `meta` starts with one, and `meta` are the info string again.
 */
function codeMeta(source: string): string | undefined {
	const info = /^[ \t]*(?:`{3,}|~{3,})[ \t]*(\S+)([^\r\n]*)/.exec(source);
	const rest = info?.[2].replace(/[ \t]+$/, '') ?? '';
	return (/^ \S/.test(rest) ? rest.slice(1) : rest) || undefined;
}

/** Single newlines are line breaks, as in plain-text descriptions. */
function withBreaks(nodes: RichTextInline[]): RichTextInline[] {
	return nodes.flatMap((node) =>
		node.type === 'text' && node.value.includes('\n')
			? node.value
					.split('\n')
					.flatMap((value, index): RichTextInline[] => [
						...(index ? [{ type: 'break' as const }] : []),
						...(value ? [{ type: 'text' as const, value }] : [])
					])
			: [node]
	);
}

/**
 * Facets index the Markdown source; a text node's value can differ from its source because
 * of escapes, entities or stripped indentation. Facets apply only where the facet's source
 * text appears unchanged within a single text node.
 */
function facetText(node: Text, context: Context): RichTextInline[] {
	const start = node.position?.start.offset;
	const end = node.position?.end.offset;
	const value = node.value;
	if (start === undefined || end === undefined) return [{ type: 'text', value }];
	const inside = context.ranges.filter((range) => range.start >= start && range.end <= end);
	if (!inside.length) return [{ type: 'text', value }];

	const source = context.source.slice(start, end);
	const map: (number | undefined)[] = [];
	let cursor = 0;
	for (let index = 0; index < source.length; index++) {
		if (cursor < value.length && source[index] === value[cursor]) map[index] = cursor++;
	}
	if (cursor !== value.length) return [{ type: 'text', value }];

	const local: FacetRange[] = [];
	for (const range of inside) {
		const from = map[range.start - start];
		const to = map[range.end - 1 - start];
		if (from === undefined || to === undefined) continue;
		if (value.slice(from, to + 1) !== context.source.slice(range.start, range.end)) continue;
		local.push({ start: from, end: to + 1, target: range.target });
	}
	return applyRanges(value, local);
}

/** Text left as written (a `$` that is no formula) joins the text around it. */
function joinText(nodes: Phrase[]): Phrase[] {
	const result: Phrase[] = [];
	for (const node of nodes) {
		const previous = result.at(-1);
		if (node.type === 'text' && previous?.type === 'text')
			result[result.length - 1] = { type: 'text', value: previous.value + node.value };
		else result.push(node);
	}
	return result;
}

/** In an article a newline inside a paragraph is a space; only an explicit break breaks. */
function soften(nodes: Phrase[]): Phrase[] {
	return nodes.map((node) =>
		node.type === 'text' && node.value.includes('\n')
			? { type: 'text', value: node.value.replace(/\n/g, ' ') }
			: node
	);
}

function image(node: Image | ImageReference, context: Context): ImageBlock | undefined {
	if (!context.article) return undefined;
	const definition = node.type === 'image' ? node : context.definitions.get(node.identifier);
	const raw = definition?.url;
	if (typeof raw !== 'string' || !raw) return undefined;
	const url = safeWebUrl(raw) ?? (context.allowImage?.(raw) ? raw : relativeLink(raw));
	if (!url) return undefined;
	return {
		type: 'image',
		url,
		...(node.alt ? { alt: node.alt } : {}),
		...(definition?.title ? { title: definition.title } : {})
	};
}

export const FOOTNOTE_ID = /^[^\s[\]^]{1,100}$/;

/**
 * `$…$` is a formula only when the dollars hug it and no digit follows, so that "$5 and $10"
 * stays text. `$$…$$` in a line is always one.
 */
function isInlineMath(raw: string, after: string | undefined): boolean {
	if (raw.startsWith('$$')) return true;
	const inner = raw.slice(1, -1);
	return !!inner && !/^\s|\s$/.test(inner) && !/[0-9]/.test(after ?? '');
}

function inline(
	nodes: PhrasingContent[],
	context: Context,
	depth: number,
	inLink = false
): RichTextInline[] {
	return phrases(nodes, context, depth, inLink, false) as RichTextInline[];
}

/** With `images`, images that can be shown are returned as image blocks among the inline nodes. */
function phrases(
	nodes: PhrasingContent[],
	context: Context,
	depth: number,
	inLink: boolean,
	images: boolean
): Phrase[] {
	const result: Phrase[] = [];
	for (const node of nodes) {
		if (depth > MAX_DEPTH && node.type !== 'text') {
			fellBack(context, 'depth', node);
			result.push({ type: 'text', value: literal(node, context) });
			continue;
		}
		const extra = node as { type: string; value?: string; identifier?: string };
		if (extra.type === 'highlight') {
			result.push({
				type: 'highlight',
				children: inline(
					(node as unknown as { children: PhrasingContent[] }).children,
					context,
					depth + 1,
					inLink
				)
			});
			continue;
		}
		if (extra.type === 'inlineMath') {
			const raw = literal(node, context);
			result.push(
				isInlineMath(raw, context.source[node.position?.end.offset ?? -1])
					? { type: 'math', value: extra.value ?? '' }
					: { type: 'text', value: raw }
			);
			continue;
		}
		switch (node.type) {
			case 'footnoteReference':
				if (FOOTNOTE_ID.test(node.identifier))
					result.push({ type: 'footnoteReference', id: node.identifier });
				else {
					fellBack(context, 'footnote', node);
					result.push({ type: 'text', value: literal(node, context) });
				}
				break;
			case 'text': {
				const text = inLink
					? [{ type: 'text' as const, value: node.value }]
					: context.detect
						? detectLinks(node.value)
						: facetText(node, context);
				result.push(...text);
				break;
			}
			case 'emphasis':
			case 'strong':
			case 'delete':
				result.push({
					type: node.type,
					children: inline(node.children, context, depth + 1, inLink)
				});
				break;
			case 'inlineCode':
				result.push({ type: 'code', value: node.value });
				break;
			case 'break':
				result.push({ type: 'break' });
				break;
			case 'link':
			case 'linkReference': {
				const definition = node.type === 'link' ? node : context.definitions.get(node.identifier);
				const url = keptLink(definition?.url, context.linkTargets);
				const children = inline(node.children, context, depth + 1, true);
				if (url && !inLink) result.push({ type: 'link', url, children });
				else result.push(...children);
				if (!url || inLink || !children.length) fellBack(context, 'link', node);
				else if (definition?.title) fellBack(context, 'linkTitle', node);
				break;
			}
			case 'image':
			case 'imageReference': {
				const block = images && !inLink ? image(node, context) : undefined;
				if (block) {
					result.push(block);
					break;
				}
				fellBack(context, 'image', node);
				// Elsewhere images are never loaded; a safe image becomes a link labeled by its alt text.
				const url = safeWebUrl(
					node.type === 'image' ? node.url : context.definitions.get(node.identifier)?.url
				);
				const alt = node.alt ?? '';
				if (url && !inLink)
					result.push({ type: 'link', url, children: [{ type: 'text', value: alt || url }] });
				else if (alt) result.push({ type: 'text', value: alt });
				break;
			}
			case 'html':
				// Raw HTML is shown as written, as text unless the app keeps it.
				if (context.keepHtml) {
					result.push({ type: 'html', value: node.value });
					break;
				}
				fellBack(context, 'html', node);
				result.push({ type: 'text', value: node.value });
				break;
			default:
				// Anything unsupported is shown as written.
				fellBack(context, 'unsupported', node);
				result.push({ type: 'text', value: literal(node as Nodes, context) });
		}
	}
	return context.article ? joinText(soften(result)) : withBreaks(result as RichTextInline[]);
}

/** A paragraph's text, with its images as blocks of their own between the pieces. */
function paragraph(nodes: PhrasingContent[], context: Context, depth: number): RichTextBlock[] {
	if (!context.article) return [{ type: 'paragraph', children: inline(nodes, context, depth) }];
	const result: RichTextBlock[] = [];
	let run: RichTextInline[] = [];
	const blank = (node: RichTextInline | undefined) =>
		node?.type === 'break' || (node?.type === 'text' && !node.value.trim());
	const flush = () => {
		while (run.length && blank(run[0])) run.shift();
		while (run.length && blank(run.at(-1))) run.pop();
		const first = run[0];
		if (first?.type === 'text') run[0] = { type: 'text', value: first.value.trimStart() };
		const last = run.at(-1);
		if (last?.type === 'text') run[run.length - 1] = { type: 'text', value: last.value.trimEnd() };
		if (run.length) result.push({ type: 'paragraph', children: run });
		run = [];
	};
	for (const node of phrases(nodes, context, depth, false, true)) {
		if (node.type === 'image') {
			flush();
			result.push(node);
		} else run.push(node);
	}
	flush();
	// An image with text in the same paragraph becomes a block of its own: written back, the
	// text is split around it.
	if (
		result.some((block) => block.type === 'image') &&
		result.some((block) => block.type !== 'image')
	)
		fellBack(
			context,
			'image',
			nodes.find((node) => node.type === 'image' || node.type === 'imageReference')
		);
	return result.length ? result : [{ type: 'paragraph', children: [] }];
}

const CALLOUT_MARK = /^\[!([A-Za-z]+)\][ \t]*(\n|$)/;

/**
 * A quote whose first line is `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]`
 * alone is a callout, as on GitHub. Returns its kind and the content without that line.
 */
function calloutOf(
	node: Blockquote,
	context: Context
): { kind: RichTextCallout; children: RootContent[] } | undefined {
	const [first, ...rest] = node.children;
	if (first?.type !== 'paragraph') return undefined;
	const [text, ...others] = first.children;
	const start = text?.position?.start.offset;
	if (text?.type !== 'text' || start === undefined) return undefined;
	const match = CALLOUT_MARK.exec(text.value);
	const kind = match?.[1].toLowerCase();
	// An escaped `\[!NOTE]` has the same value, and is no callout.
	if (!match || !isCallout(kind) || !context.source.startsWith('[!', start)) return undefined;
	const value = text.value.slice(match[0].length);
	const line = context.source.indexOf('\n', start);
	// The marker alone, then a hard break: the break goes with it.
	if (!value && !match[2] && others.length && others[0].type !== 'break') return undefined;
	const remaining: PhrasingContent[] = value
		? [
				{
					...text,
					value,
					position: {
						...text.position!,
						start: { ...text.position!.start, offset: line < 0 ? start : line + 1 }
					}
				},
				...others
			]
		: others[0]?.type === 'break'
			? others.slice(1)
			: others;
	return {
		kind,
		children: remaining.length ? [{ ...first, children: remaining }, ...rest] : rest
	};
}

/** Whether only a line break, no empty line, stands between two nodes. */
function adjacent(context: Context, before?: Nodes, after?: Nodes): boolean {
	const end = before?.position?.end.offset;
	const start = after?.position?.start.offset;
	if (end === undefined || start === undefined || start < end) return false;
	const gap = context.source.slice(end, start);
	return gap.indexOf('\n') === gap.lastIndexOf('\n') && gap.includes('\n');
}

function blocks(nodes: RootContent[], context: Context, depth: number): RichTextBlock[] {
	const result: RichTextBlock[] = [];
	for (const [index, node] of nodes.entries()) {
		if (depth > MAX_DEPTH) {
			fellBack(context, 'depth', node);
			result.push({
				type: 'paragraph',
				children: withBreaks([{ type: 'text', value: literal(node, context) }])
			});
			continue;
		}
		if ((node as { type: string }).type === 'math') {
			result.push({ type: 'math', value: (node as { value?: string }).value ?? '' });
			continue;
		}
		switch (node.type) {
			case 'footnoteDefinition':
				if (FOOTNOTE_ID.test(node.identifier))
					result.push({
						type: 'footnoteDefinition',
						id: node.identifier,
						children: blocks(node.children, context, depth + 1)
					});
				else fellBack(context, 'footnote', node);
				break;
			case 'paragraph':
				result.push(...paragraph(node.children, context, depth));
				break;
			case 'table': {
				const width = Math.max(1, ...node.children.map((row) => row.children.length));
				context.cells -= width * node.children.length;
				if (context.cells < 0) {
					fellBack(context, 'tableCells', node);
					result.push({
						type: 'paragraph',
						children: withBreaks([{ type: 'text', value: literal(node, context) }])
					});
					break;
				}
				result.push({
					type: 'table',
					align: Array.from(
						{ length: width },
						(_, index): RichTextAlign => node.align?.[index] ?? null
					),
					rows: node.children.map((row) =>
						Array.from({ length: width }, (_, index) =>
							inline(row.children[index]?.children ?? [], context, depth + 1)
						)
					)
				});
				break;
			}
			case 'heading':
				result.push({
					type: 'heading',
					depth: node.depth,
					children: inline(node.children, context, depth)
				});
				break;
			case 'blockquote': {
				const callout = context.article ? calloutOf(node, context) : undefined;
				result.push({
					type: 'blockquote',
					children: blocks(callout?.children ?? node.children, context, depth + 1),
					...(callout ? { callout: callout.kind } : {})
				});
				break;
			}
			case 'list':
				result.push({
					type: 'list',
					ordered: !!node.ordered,
					...(node.ordered && typeof node.start === 'number' ? { start: node.start } : {}),
					items: node.children.map((item) => blocks(item.children, context, depth + 1)),
					...(node.children.some((item) => typeof item.checked === 'boolean')
						? { checked: node.children.map((item) => item.checked ?? null) }
						: {})
				});
				break;
			case 'code': {
				const meta = node.lang && node.meta ? codeMeta(literal(node, context)) : undefined;
				result.push({
					type: 'codeBlock',
					value: node.value,
					...(node.lang ? { lang: node.lang } : {}),
					...(meta ? { meta } : {})
				});
				break;
			}
			case 'thematicBreak':
				result.push({ type: 'thematicBreak' });
				break;
			case 'html':
				if (context.keepHtml) {
					result.push({
						type: 'html',
						value: node.value,
						...(adjacent(context, nodes[index - 1], node) ? { tightBefore: true as const } : {}),
						...(adjacent(context, node, nodes[index + 1]) ? { tightAfter: true as const } : {})
					});
					break;
				}
				fellBack(context, 'html', node);
				result.push({
					type: 'paragraph',
					children: withBreaks([{ type: 'text', value: node.value }])
				});
				break;
			case 'definition':
				// One nothing refers to, or a second one for the same label, is left out.
				if (!context.used.has(node.identifier) || context.definitions.get(node.identifier) !== node)
					fellBack(context, 'definition', node);
				break;
			default:
				fellBack(context, 'unsupported', node);
				result.push({
					type: 'paragraph',
					children: withBreaks([{ type: 'text', value: literal(node, context) }])
				});
		}
	}
	return result;
}

function collectDefinitions(
	node: Nodes,
	definitions: Map<string, Definition>,
	used: Set<string>,
	depth = 0
) {
	if (node.type === 'definition') {
		if (!definitions.has(node.identifier)) definitions.set(node.identifier, node);
	} else if ('children' in node && depth <= MAX_DEPTH + 1) {
		if (node.type === 'linkReference') used.add(node.identifier);
		for (const child of node.children) collectDefinitions(child, definitions, used, depth + 1);
	} else if (node.type === 'imageReference') used.add(node.identifier);
}

/**
 * CommonMark plus ~~strikethrough~~, with facets applied to the parsed text. Raw HTML is shown
 * literally, images become links, and links keep HTTP(S), relative destinations (`/docs`,
 * `other.md`, `#heading`) and the app's `linkTargets`. With `article`,
 * images, tables, footnotes, task lists, `$math$`, `==highlights==` and callouts (`> [!NOTE]`)
 * are kept and newlines inside a paragraph wrap. Text that exceeds the parser's limits is
 * returned as a plain-text document.
 *
 * Where the parser gave up on part of the text (shown it as written, or left something out),
 * the document has `complete: false` and lists what in `fallbacks`; see `MarkdownFallback`.
 */
export function parseMarkdown(text: string, options: MarkdownOptions = {}): RichTextDocument {
	const article = !!options.article;
	const limit = markdownLimit(text, article);
	// A text whose every line ends with `\r\n` is read with `\n` and written back with `\r\n`.
	const crlf =
		!!options.keepLineEndings &&
		!limit &&
		text.includes('\r') &&
		!hasFacets(options.facets) &&
		onlyCrlf(text);
	const source = crlf ? text.replaceAll('\r\n', '\n') : text;
	const frontMatter =
		options.keepFrontMatter && !limit ? FRONT_MATTER.exec(source)?.[0] : undefined;
	const before = sourceFallbacks(crlf ? source : text, { frontMatter: !!frontMatter });
	if (limit)
		return { ...parsePlainText(text, options), complete: false, fallbacks: [limit, ...before] };
	const shift = frontMatter?.length ?? 0;
	const body = source.slice(shift);
	const tree = markdownTree(body, { article }) as Root;
	const definitions = new Map<string, Definition>();
	const used = new Set<string>();
	collectDefinitions(tree, definitions, used);
	const context: Context = {
		source: body,
		// Facets index the whole text; those in front matter are left out.
		ranges: resolveFacets(source, options.facets).flatMap((range) =>
			range.start >= shift ? [{ ...range, start: range.start - shift, end: range.end - shift }] : []
		),
		detect: !hasFacets(options.facets) && !!options.detectLinks,
		definitions,
		article,
		allowImage: options.allowImage,
		linkTargets: options.linkTargets,
		cells: MAX_TABLE_CELLS,
		used,
		fallbacks: before,
		keepHtml: !!options.keepHtml,
		shift
	};
	const children = blocks(tree.children, context, 0);
	if (frontMatter)
		children.unshift({
			type: 'frontMatter',
			value: frontMatter.replace(/\r?\n$/, ''),
			// The text goes on in the next line, without an empty line between.
			...(/^[ \t]*\S/.test(body.split('\n', 1)[0]) ? { tightAfter: true as const } : {})
		});
	const parsed: RichTextDocument = { version: 1, markdown: true, children };
	if (crlf) {
		parsed.lineEnding = '\r\n';
		// Offsets in the text as given, where every line break is two characters.
		for (const fallback of context.fallbacks)
			if (fallback.offset)
				fallback.offset += source.slice(0, fallback.offset).split('\n').length - 1;
	}
	return context.fallbacks.length
		? { ...parsed, complete: false, fallbacks: context.fallbacks }
		: parsed;
}
