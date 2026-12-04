import { detectTokens } from './detect.js';
import {
	isCallout,
	safeWebUrl,
	type RichTextBlock,
	type RichTextDocument,
	type RichTextInline
} from './document.js';
import { exceedsMarkdownLimits, FOOTNOTE_ID, parseMarkdown } from './markdown.js';

export type MarkdownWriteOptions = {
	/** Write article Markdown, as `parseMarkdown` reads with `article`: line breaks are explicit. */
	article?: boolean;
};

/** A stretch of text with one set of formatting; `br` is a line break. */
type Run = {
	text: string;
	strong?: boolean;
	emphasis?: boolean;
	delete?: boolean;
	highlight?: boolean;
	code?: boolean;
	/** TeX source, written between dollars. */
	math?: boolean;
	/** Raw HTML, written as it is. */
	html?: boolean;
	/** A footnote reference with this id; it has no text. */
	ref?: string;
	link?: string;
	br?: boolean;
};

const MAX_DEPTH = 32;
const STYLES = ['strong', 'emphasis', 'delete', 'highlight'] as const;

function sameMarks(a: Run, b: Run): boolean {
	return (
		!a.br === !b.br &&
		!a.strong === !b.strong &&
		!a.emphasis === !b.emphasis &&
		!a.delete === !b.delete &&
		!a.highlight === !b.highlight &&
		!a.code === !b.code &&
		!a.math === !b.math &&
		!a.html === !b.html &&
		a.ref === b.ref &&
		a.link === b.link
	);
}

function merge(runs: Run[]): Run[] {
	const result: Run[] = [];
	for (const run of runs) {
		if (!run.br && !run.ref && !run.text) continue;
		const previous = result.at(-1);
		if (previous && !run.br && !previous.br && !run.ref && sameMarks(previous, run))
			previous.text += run.text;
		else result.push({ ...run });
	}
	return result;
}

function plainText(nodes: readonly RichTextInline[], depth = 0): string {
	if (depth > MAX_DEPTH) return '';
	return nodes
		.map((node) =>
			node.type === 'text' || node.type === 'code' || node.type === 'math' || node.type === 'html'
				? node.value
				: node.type === 'break'
					? '\n'
					: node.type === 'mention' || node.type === 'tag'
						? node.text
						: node.type === 'footnoteReference'
							? ''
							: plainText(node.children, depth + 1)
		)
		.join('');
}

/**
 * A web link written as its own destination is plain text again once it is serialized, and
 * found again when read. Other destinations (an app's `linkTargets`) stay links.
 */
function isAutolink(node: Extract<RichTextInline, { type: 'link' }>): boolean {
	if (!safeWebUrl(node.url) || node.children.some((child) => child.type !== 'text')) return false;
	const label = plainText(node.children);
	return label === node.url || (!/\s/.test(label) && safeWebUrl(label) === node.url);
}

function flatten(nodes: readonly RichTextInline[], marks: Omit<Run, 'text'>, depth = 0): Run[] {
	if (depth > MAX_DEPTH) return [];
	return nodes.flatMap((node): Run[] => {
		switch (node.type) {
			case 'text':
				return node.value
					.split('\n')
					.flatMap((text, index) => [
						...(index ? [{ text: '', br: true }] : []),
						{ ...marks, text }
					]);
			case 'break':
				return [{ text: '', br: true }];
			case 'code':
				return [{ ...marks, code: true, text: node.value.replace(/\n/g, ' ') }];
			case 'math':
				return [{ ...marks, math: true, text: node.value.replace(/\n/g, ' ') }];
			case 'html':
				// As written, a line break in a tag included.
				return [{ ...marks, html: true, text: node.value }];
			case 'footnoteReference':
				// Without the surrounding formatting, which then closes and opens around it.
				return FOOTNOTE_ID.test(node.id) ? [{ text: '', ref: node.id }] : [];
			case 'mention':
			case 'tag':
				return [{ ...marks, text: node.text.replace(/\n/g, ' ') }];
			case 'link':
				return flatten(
					node.children,
					marks.link || isAutolink(node) ? marks : { ...marks, link: node.url },
					depth + 1
				);
			case 'strong':
			case 'emphasis':
			case 'delete':
			case 'highlight':
				return flatten(node.children, { ...marks, [node.type]: true }, depth + 1);
			default:
				return [];
		}
	});
}

/**
 * Markdown cannot put whitespace directly inside `**` or at the edges of a line, so it moves
 * out of the formatting and is dropped at line edges. Rendering is unaffected.
 */
function hoistWhitespace(input: Run[]): Run[] {
	let runs = merge(input);
	const result: Run[] = [];
	runs.forEach((run, index) => {
		if (
			run.br ||
			run.code ||
			run.math ||
			run.html ||
			run.ref ||
			!STYLES.some((style) => run[style])
		)
			return void result.push(run);
		const previous = runs[index - 1];
		const next = runs[index + 1];
		const keep = (...neighbors: (Run | undefined)[]): Run => {
			const piece: Run = { text: '', link: run.link };
			for (const style of STYLES)
				if (
					run[style] &&
					neighbors.every((neighbor) => neighbor && !neighbor.br && neighbor[style])
				)
					piece[style] = true;
			return piece;
		};
		const [, leading, core, trailing] = /^(\s*)([\s\S]*?)(\s*)$/.exec(run.text)!;
		if (!core) return void result.push({ ...keep(previous, next), text: run.text });
		if (leading) result.push({ ...keep(previous), text: leading });
		result.push({ ...run, text: core });
		if (trailing) result.push({ ...keep(next), text: trailing });
	});
	runs = merge(result);
	// Drop whitespace at the start and end of every line, until nothing is left to drop.
	for (;;) {
		const trimmed: Run[] = [];
		runs.forEach((run, index) => {
			if (run.br || run.code || run.math || run.html || run.ref) return void trimmed.push(run);
			let text = run.text;
			const previous = runs[index - 1];
			const next = runs[index + 1];
			if (!previous || previous.br) text = text.replace(/^\s+/, '');
			if (!next || next.br) text = text.replace(/\s+$/, '');
			if (text) trimmed.push({ ...run, text });
		});
		const merged = merge(trimmed);
		if (
			merged.length === runs.length &&
			merged.every((run, index) => run.text === runs[index].text)
		)
			return merged;
		runs = merged;
	}
}

/** Lines of one paragraph. An empty line separates paragraphs. */
function paragraphs(nodes: readonly RichTextInline[]): Run[][][] {
	const result: Run[][][] = [];
	let lines: Run[][] = [];
	let line: Run[] = [];
	const endLine = () => {
		if (line.length) lines.push(line);
		else if (lines.length) {
			result.push(lines);
			lines = [];
		}
		line = [];
	};
	for (const run of hoistWhitespace(flatten(nodes, {}))) {
		if (run.br) endLine();
		else line.push(run);
	}
	endLine();
	if (lines.length) result.push(lines);
	return result;
}

// --- Comparison -------------------------------------------------------------------------

type Shape = unknown;

function cellRuns(cell: readonly RichTextInline[]): Run[] {
	return headingRuns(paragraphs(cell).flat());
}

/** Per item whether it is a task and done; undefined for a list without tasks. */
function tasks(block: Extract<RichTextBlock, { type: 'list' }>): (boolean | null)[] | undefined {
	return block.checked?.some((value) => typeof value === 'boolean')
		? block.items.map((_, index) => block.checked![index] ?? null)
		: undefined;
}

function shapeOf(blocks: readonly RichTextBlock[], depth = 0): Shape[] {
	if (depth > MAX_DEPTH) return [];
	return blocks.flatMap((block): Shape[] => {
		switch (block.type) {
			case 'paragraph':
				return paragraphs(block.children).map((lines) => ({ p: lines }));
			case 'heading': {
				const lines = paragraphs(block.children).flat();
				return [{ h: block.depth, runs: headingRuns(lines) }];
			}
			case 'blockquote':
				return [{ q: shapeOf(block.children, depth + 1), co: block.callout ?? false }];
			case 'list':
				return [
					{
						l: block.ordered ? (block.start ?? 1) : false,
						k: tasks(block) ?? false,
						items: block.items.map((item) => shapeOf(item, depth + 1))
					}
				];
			case 'math':
				return [{ m: block.value }];
			case 'html':
				return [{ html: block.value }];
			case 'frontMatter':
				return [{ fm: block.value }];
			case 'footnoteDefinition':
				return [{ f: block.id, c: shapeOf(block.children, depth + 1) }];
			case 'codeBlock':
				return [{ c: block.value, lang: block.lang ?? '', meta: codeInfo(block).meta }];
			case 'thematicBreak':
				return [{ hr: true }];
			case 'image':
				return [
					{
						img: safeWebUrl(block.url) ?? block.url,
						alt: (block.alt ?? '').replace(/[\r\n]+/g, ' '),
						title: (block.title ?? '').replace(/[\r\n]+/g, ' ')
					}
				];
			case 'table':
				return [
					{
						t: block.align.map((align) => align ?? ''),
						rows: block.rows.map((row) => row.map(cellRuns))
					}
				];
			default:
				return [];
		}
	});
}

function headingRuns(lines: Run[][]): Run[] {
	// A heading or a cell is one line: a line break inside a tag (`<a\nhref="x">`) is a space.
	return merge(
		lines.flatMap((line, index) => [
			...(index ? [{ text: ' ' }] : []),
			...line.map((run) => (run.html ? { ...run, text: run.text.replace(/\n/g, ' ') } : run))
		])
	);
}

function sameShape(a: readonly RichTextBlock[], b: readonly RichTextBlock[]): boolean {
	// Formatting is a set: `***a***` and `**_a_**` nest the same two the other way around.
	const key = (_: string, value: unknown) =>
		value === false
			? undefined
			: value && typeof value === 'object' && !Array.isArray(value)
				? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
				: value;
	return JSON.stringify(shapeOf(a), key) === JSON.stringify(shapeOf(b), key);
}

// --- Inline -----------------------------------------------------------------------------

const ALNUM = /[\p{L}\p{N}]/u;
const ENTITY = /^&(?:[A-Za-z][A-Za-z0-9]{0,31}|#[0-9]{1,7}|#[xX][0-9A-Fa-f]{1,6});/;

/** Backslash-escape only what Markdown would otherwise read as syntax. */
function escapeText(text: string, inLink: boolean, article = false): string {
	let out = '';
	for (let index = 0; index < text.length; index++) {
		const char = text[index];
		const before = text[index - 1];
		const after = text[index + 1];
		let escape = false;
		switch (char) {
			case '\\':
				escape = after === undefined || /[!-/:-@[-`{-~]/.test(after);
				break;
			case '*':
				escape = !(
					before !== undefined &&
					after !== undefined &&
					/\s/.test(before) &&
					/\s/.test(after)
				);
				break;
			case '_':
				escape = !(
					before !== undefined &&
					after !== undefined &&
					ALNUM.test(before) &&
					ALNUM.test(after)
				);
				break;
			case '~':
				escape = before === '~' || after === '~';
				break;
			case '=':
				// Exactly two could open or close a highlight, unless spaces surround them.
				escape =
					article &&
					after === '=' &&
					before !== '=' &&
					text[index + 2] !== '=' &&
					!(before !== undefined && /\s/.test(before) && /\s/.test(text[index + 2] ?? 'x'));
				break;
			case '`':
			case '[':
				escape = true;
				break;
			case ']':
				escape = inLink;
				break;
			case '<':
				escape = after !== undefined && /[A-Za-z/!?]/.test(after);
				break;
			case '&':
				escape = ENTITY.test(text.slice(index));
				break;
		}
		out += escape ? `\\${char}` : char;
	}
	return out;
}

function escapeAll(text: string): string {
	return text.replace(/[!-/:-@[-`{-~]/g, '\\$&');
}

/** URLs keep their own characters so that they are still found as links afterwards. */
function textMarkdown(
	text: string,
	inLink: boolean,
	aggressive: boolean,
	article: boolean
): string {
	if (aggressive) return escapeAll(text);
	if (inLink) return escapeText(text, true, article);
	// Text next to a URL is escaped on its own, without the URL as a neighbor.
	let out = '';
	let chunk = '';
	for (const token of detectTokens(text)) {
		if (token.type !== 'autolink') {
			chunk += token.raw;
			continue;
		}
		out += escapeText(chunk, false, article);
		chunk = '';
		out +=
			escapeText(token.raw, false) === token.raw
				? token.raw
				: /[<>\s]/.test(token.raw)
					? escapeText(token.raw, false)
					: `<${token.raw}>`;
	}
	return out + escapeText(chunk, false, article);
}

function codeSpan(value: string): string {
	let fence = '`';
	while (value.includes(fence)) fence += '`';
	const pad =
		value.startsWith('`') || value.endsWith('`') || (/^ .* $/.test(value) && value.trim())
			? ' '
			: '';
	return value ? `${fence}${pad}${value}${pad}${fence}` : '';
}

/** A formula holding a dollar is written between two. */
function mathSpan(value: string): string {
	const fence = value.includes('$') ? '$$' : '$';
	return value ? `${fence}${value}${fence}` : '';
}

function linkDestination(url: string): string {
	return /[\s()<>\\]/.test(url) ? `<${url.replace(/[<>\\]/g, '\\$&')}>` : url;
}

/** Escape text that would start a block when it begins a line. */
function escapeLineStart(line: string, plain: string): string {
	if (/^(?:=+|-+)\s*$/.test(plain) || /^([-_*])(?:\s*\1){2,}\s*$/.test(plain))
		return line.startsWith('\\') ? line : `\\${line}`;
	if (/^#{1,6}(?:\s|$)/.test(line) || /^>/.test(line) || /^[-+*](?:\s|$)/.test(line))
		return `\\${line}`;
	const ordered = /^(\d{1,9})([.)])(?=\s|$)/.exec(line);
	if (ordered) return `${ordered[1]}\\${line.slice(ordered[1].length)}`;
	return line;
}

type Open = { mark: 'link' | (typeof STYLES)[number]; close: string; url?: string };

// Parsers disagree on whether symbols outside ASCII, such as emoji, are punctuation, so they
// count as both.
const WORD = /^[^\s\p{P}!-/:-@[-`{-~]$/u;
const PUNCTUATION = /^[\p{P}\p{S}]$/u;

/** A character reference reads as the same character, but counts as punctuation next to `**`. */
function reference(char: string): string {
	return `&#x${char.codePointAt(0)!.toString(16)};`;
}

/**
 * How a block is written: `minimal` escapes only what would be syntax and opens the mark that
 * runs longest outside (`~~**a** b~~`); `fixed` opens marks in one order, as before;
 * `aggressive` also escapes all punctuation, with the longest mark outside, and
 * `aggressiveFixed` with the one order. Each is tried in turn until the block reads back the
 * same; the last is written whatever it reads as.
 */
type Style = 'minimal' | 'fixed' | 'aggressive' | 'aggressiveFixed';

/** Per run, the index after the last run its link and each style go on to; linear. */
function markEnds(runs: Run[]): { link: number[] } & Record<(typeof STYLES)[number], number[]> {
	const ends = {
		link: new Array<number>(runs.length),
		...Object.fromEntries(STYLES.map((style) => [style, new Array<number>(runs.length)]))
	} as { link: number[] } & Record<(typeof STYLES)[number], number[]>;
	for (let index = runs.length - 1; index >= 0; index--) {
		const run = runs[index];
		const next = runs[index + 1];
		ends.link[index] = run.link && next?.link === run.link ? ends.link[index + 1] : index + 1;
		for (const style of STYLES)
			ends[style][index] = run[style] && next?.[style] ? ends[style][index + 1] : index + 1;
	}
	return ends;
}

function lineMarkdown(runs: Run[], style: Style, article = false): string {
	const aggressive = style === 'aggressive' || style === 'aggressiveFixed';
	const ends = style === 'minimal' || style === 'aggressive' ? markEnds(runs) : undefined;
	// The line in pieces, joined once at the end: reading the end of a string built with `+=`
	// flattens all of it, which made writing a long line quadratic.
	const parts: string[] = [];
	const append = (piece: string) => {
		if (piece) parts.push(piece);
	};
	const last = () => parts.at(-1) ?? '';
	const stack: Open[] = [];
	// Set when formatting has just closed in a way that needs a non-word character after it.
	let boundary = false;
	const lastChar = () => Array.from(last().slice(-2)).at(-1) ?? '';
	const close = (count: number) => {
		while (stack.length > count) {
			const open = stack.pop()!;
			// `**Hi!**there` does not close: after punctuation, a closing run must not be followed
			// by a word character. Underscores never close before one.
			if (open.mark !== 'link' && (PUNCTUATION.test(lastChar()) || open.close.startsWith('_')))
				boundary = true;
			append(open.close);
		}
	};
	for (const [index, run] of runs.entries()) {
		const wanted: Open[] = [];
		if (run.link)
			wanted.push({ mark: 'link', close: `](${linkDestination(run.link)})`, url: run.link });
		for (const style of STYLES) if (run[style]) wanted.push({ mark: style, close: '' });
		// `~~**a** b~~`, not `**~~a~~**~~ b~~`. Ties keep the usual order. Right after a letter,
		// what opens first stays as in the usual order: `Ver**[a](u)b**` would not open, where
		// `Ver[**a**](u)**b**` does.
		if (ends && wanted.length > 1) {
			const usual = wanted.find((open) => !stack.some((item) => item.mark === open.mark));
			const sorted = [...wanted].sort((a, b) => ends[b.mark][index] - ends[a.mark][index]);
			const first = sorted.find((open) => !stack.some((item) => item.mark === open.mark));
			if (!WORD.test(lastChar()) || first === usual) wanted.splice(0, wanted.length, ...sorted);
		}
		// Keep what continues from the previous run, close the rest.
		let keep = 0;
		while (
			keep < stack.length &&
			wanted.some((open) => open.mark === stack[keep].mark && open.url === stack[keep].url)
		)
			keep++;
		close(keep);
		let piece = run.ref
			? `[^${run.ref}]`
			: run.html
				? run.text
				: run.math
					? mathSpan(run.text)
					: run.code
						? codeSpan(run.text)
						: textMarkdown(run.text, !!run.link, aggressive, article);
		const first = Array.from(piece)[0] ?? '';
		const opening = wanted.filter((open) => !stack.some((item) => item.mark === open.mark));
		for (const [position, open] of opening.entries()) {
			boundary = false;
			if (open.mark === 'link') append('[');
			else {
				// `a**(b)**` does not open: before punctuation, an opening run must not follow a
				// word character. What follows may be another mark opening (`a~~==b==~~`).
				const before = lastChar();
				const after = position + 1 < opening.length ? '[' : first;
				if (WORD.test(before) && PUNCTUATION.test(after))
					parts[parts.length - 1] = last().slice(0, -before.length) + reference(before);
				// Next to an asterisk, underscores keep the two delimiter runs apart.
				const char =
					open.mark === 'delete'
						? '~'
						: open.mark === 'highlight'
							? '='
							: last().endsWith('*')
								? '_'
								: '*';
				open.close = char.repeat(open.mark === 'emphasis' ? 1 : 2);
				append(open.close);
			}
			stack.push(open);
		}
		if (boundary && WORD.test(first)) piece = reference(first) + piece.slice(first.length);
		boundary = false;
		append(piece);
	}
	close(0);
	const out = parts.join('');
	const first = runs[0];
	const plain = runs.every(
		(run) => !run.code && !run.html && !run.link && !STYLES.some((style) => run[style])
	)
		? runs.map((run) => run.text).join('')
		: '';
	return first &&
		!first.code &&
		!first.html &&
		!first.link &&
		!STYLES.some((style) => first[style]) &&
		!aggressive
		? escapeLineStart(out, plain)
		: out;
}

// --- Blocks -----------------------------------------------------------------------------

function indent(text: string, first: string, rest: string): string {
	return text
		.split('\n')
		.map((line, index) => (index ? (line ? rest + line : rest.trimEnd()) : first + line))
		.join('\n');
}

function isTight(items: readonly RichTextBlock[][]): boolean {
	return items.every(
		(item) =>
			item.length <= 2 &&
			(!item[0] || item[0].type === 'paragraph') &&
			(!item[1] || (item[1].type === 'list' && isTight(item[1].items))) &&
			(item[0]?.type !== 'paragraph' || paragraphs(item[0].children).length <= 1)
	);
}

const ALIGN = { left: ':--', center: ':-:', right: '--:' } as const;
const alignMark = (align: keyof typeof ALIGN | null | undefined) =>
	(align && ALIGN[align]) || '---';

/**
 * In a table a pipe ends the cell unless a backslash escapes it, also inside code, where the
 * backslash is otherwise content. Code cannot say "an odd number of backslashes, then a pipe",
 * so such a pipe is written as text between two pieces of code.
 */
/** A pipe after an odd number of backslashes. */
const ODD_PIPE = /(?<=(?<!\\)(?:\\\\)*\\)(\|)/;

function cellSafe(runs: Run[]): Run[] {
	return runs.flatMap((run): Run[] => {
		if (!run.code || !ODD_PIPE.test(run.text)) return [run];
		return run.text
			.split(ODD_PIPE)
			.map((text) => (text === '|' ? { ...run, code: undefined, text } : { ...run, text }))
			.filter((piece) => piece.text);
	});
}

function tableMarkdown(
	block: Extract<RichTextBlock, { type: 'table' }>,
	style: Style,
	article: boolean
): string {
	const width = Math.max(1, block.align.length, ...block.rows.map((row) => row.length));
	const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
	const row = (cells: readonly RichTextInline[][]) =>
		line(
			Array.from({ length: width }, (_, index) =>
				// Escape each pipe that is not escaped yet: one after an even number of backslashes.
				lineMarkdown(cellSafe(cellRuns(cells[index] ?? [])), style, article).replace(
					/(\\*)\|/g,
					(match, slashes: string) => (slashes.length % 2 ? match : `${slashes}\\|`)
				)
			)
		);
	const [header = [], ...body] = block.rows;
	return [
		row(header),
		line(Array.from({ length: width }, (_, index) => alignMark(block.align[index]))),
		...body.map(row)
	].join('\n');
}

function escapeTitle(value: string): string {
	return value
		.replace(/[\r\n]+/g, ' ')
		.replace(/["\\]/g, '\\$&')
		.replace(/&(?=(?:[A-Za-z][A-Za-z0-9]{0,31}|#[0-9]{1,7}|#[xX][0-9A-Fa-f]{1,6});)/g, '\\&');
}

function imageMarkdown(
	block: Extract<RichTextBlock, { type: 'image' }>,
	style: Style,
	article: boolean
): string {
	const aggressive = style === 'aggressive' || style === 'aggressiveFixed';
	const title = block.title ? ` "${escapeTitle(block.title)}"` : '';
	const altText = (block.alt ?? '').replace(/[\r\n]+/g, ' ');
	const alt = aggressive ? escapeAll(altText) : escapeText(altText, true, article);
	return `![${alt}](${linkDestination(block.url)}${title})`;
}

/** How one block is written: its style, and whether HTML in it is set apart by empty lines. */
type Choice = { style: Style; loose: boolean };

function blocksMarkdown(
	blocks: readonly RichTextBlock[],
	baseStyle: Style,
	depth: number,
	inList = false,
	article = false,
	looseAll = false,
	choices?: readonly Choice[]
): string[] {
	if (depth > MAX_DEPTH) return [];
	const result: string[] = [];
	let previousList: { ordered: boolean; alternate: boolean } | undefined;
	/** Set after HTML that the next block followed on the next line, as it was written. */
	let joinNext = false;
	for (const [index, block] of blocks.entries()) {
		let list: typeof previousList;
		const count = result.length;
		// How this block is written, when the caller chose it block by block.
		const style = choices?.[index]?.style ?? baseStyle;
		const loose = looseAll || !!choices?.[index]?.loose;
		const join =
			!loose && joinNext && !choices?.[index - 1]?.loose
				? true
				: !loose && block.type === 'html' && !!block.tightBefore;
		joinNext = false;
		switch (block.type) {
			case 'paragraph':
				for (const lines of paragraphs(block.children))
					result.push(
						lines.map((line) => lineMarkdown(line, style, article)).join(article ? '\\\n' : '\n')
					);
				break;
			case 'heading': {
				const text = lineMarkdown(headingRuns(paragraphs(block.children).flat()), style, article);
				const depthMark = '#'.repeat(Math.min(6, Math.max(1, Math.trunc(block.depth) || 1)));
				// A trailing run of # would be read as the optional closing sequence.
				result.push(text ? `${depthMark} ${text.replace(/(^|\s)(#+)$/, '$1\\$2')}` : depthMark);
				break;
			}
			case 'blockquote': {
				const inner = blocksMarkdown(block.children, style, depth + 1, false, article, loose).join(
					'\n\n'
				);
				// A callout opens with its marker; other blocks than text follow after an empty line.
				const mark =
					article && isCallout(block.callout) ? `[!${block.callout.toUpperCase()}]` : undefined;
				const gap = block.children[0]?.type === 'paragraph' ? '\n' : '\n\n';
				result.push(indent(mark ? (inner ? mark + gap + inner : mark) : inner, '> ', '> '));
				break;
			}
			case 'list': {
				// Two lists in a row need different markers, or they would read as one list.
				list = {
					ordered: block.ordered,
					alternate: previousList?.ordered === block.ordered && !previousList.alternate
				};
				const tight = isTight(block.items);
				const checked = tasks(block);
				const items = block.items.map((item, index) => {
					const marker = block.ordered
						? `${(block.start ?? 1) + index}${list!.alternate ? ')' : '.'}`
						: list!.alternate
							? '*'
							: '-';
					const task = checked?.[index];
					const inner =
						(typeof task === 'boolean' ? (task ? '[x] ' : '[ ] ') : '') +
						blocksMarkdown(item, style, depth + 1, true, article, loose).join(
							tight ? '\n' : '\n\n'
						);
					return inner ? indent(inner, `${marker} `, ' '.repeat(marker.length + 1)) : marker;
				});
				result.push(items.join(tight ? '\n' : '\n\n'));
				break;
			}
			case 'codeBlock': {
				const { lang, meta } = codeInfo(block);
				const info = lang + (meta && !/^\s/.test(meta) ? ' ' : '') + meta;
				// A backtick fence cannot have one in its info string.
				const mark = meta.includes('`') ? '~' : '`';
				let fence = mark.repeat(3);
				while (block.value.includes(fence)) fence += mark;
				result.push(`${fence}${info}\n${block.value ? `${block.value}\n` : ''}${fence}`);
				break;
			}
			case 'thematicBreak':
				// `- ---` would itself be a thematic break.
				result.push(inList ? '***' : '---');
				break;
			case 'image':
				result.push(imageMarkdown(block, style, article));
				break;
			case 'math':
				result.push(`$$\n${block.value}\n$$`);
				break;
			case 'footnoteDefinition': {
				if (!FOOTNOTE_ID.test(block.id)) break;
				const inner = blocksMarkdown(block.children, style, depth + 1, false, article, loose).join(
					'\n\n'
				);
				result.push(indent(inner, `[^${block.id}]: `, '    '));
				break;
			}
			case 'table':
				result.push(tableMarkdown(block, style, article));
				break;
			case 'html':
				// As written. An empty line after it ends it, unless it ended by itself (a comment)
				// and the next block followed on the next line, as read; the read-back check holds.
				if (block.value) result.push(block.value);
				joinNext = !!block.tightAfter && result.length > count;
				break;
			case 'frontMatter':
				// Only first, where it is read as front matter again.
				if (!count && !depth && !inList && block.value) {
					result.push(block.value);
					joinNext = !!block.tightAfter;
				}
				break;
		}
		// Followed on the next line, without the empty line between.
		if (join && count > 0 && result.length === count + 1)
			result.splice(count - 1, 2, `${result[count - 1]}\n${result[count]}`);
		previousList = list;
	}
	return result;
}

/**
 * A document as Markdown that `parseRichText(text, { markdown: true })` reads back as the same
 * document. Only characters that would otherwise be syntax are escaped, so plain links,
 * mentions and hashtags stay detectable in the source. Mentions and hashtags are written as
 * their text; a link labeled with its own URL is written as that URL. Output that fails to
 * read back (unusual punctuation next to formatting) is escaped more heavily instead.
 */
export function richTextToMarkdown(
	content: RichTextDocument,
	options: MarkdownWriteOptions = {}
): string {
	const article = !!options.article;
	const blocks = Array.isArray(content.children) ? content.children : [];
	const ending = content.lineEnding === '\r\n' ? content.lineEnding : undefined;
	// Read back as the document was made: with HTML and front matter only when it holds them, so
	// that a document without them is checked exactly as before.
	const keep = keptKinds(blocks);
	const reads = (markdown: string, part: readonly RichTextBlock[]) =>
		readsAs(markdown, part, article, keep);
	const write = (
		part: readonly RichTextBlock[],
		style: Style,
		loose = false,
		choices?: readonly Choice[]
	) => blocksMarkdown(part, style, 0, false, article, loose, choices).join('\n\n');
	const minimal = write(blocks, 'minimal');
	if (exceedsMarkdownLimits(minimal, article) || reads(minimal, blocks))
		return withEnding(minimal, ending);
	// Find the blocks that did not survive and write only those otherwise. Front matter stays
	// where it is: first.
	const kept = blocks.filter((block, index) => block.type !== 'frontMatter' || !index);
	const choices = kept.map((block): Choice => {
		for (const style of ['minimal', 'fixed', 'aggressive'] as const)
			if (reads(write([block], style), [block])) return { style, loose: false };
		// HTML written next to a block as it was can read differently there (a tag that does not
		// end a paragraph joins it); then it is set apart by an empty line.
		if (hasHtml([block]) && reads(write([block], 'minimal', true), [block]))
			return { style: 'minimal', loose: true };
		return { style: 'aggressiveFixed', loose: true };
	});
	// Written together, so that HTML stays next to what it followed and two lists in a row keep
	// apart; failing that, HTML is set apart everywhere, and failing that each block on its own.
	const together = write(kept, 'minimal', false, choices);
	if (reads(together, kept)) return withEnding(together, ending);
	const apart = write(kept, 'minimal', true, choices);
	if (reads(apart, kept)) return withEnding(apart, ending);
	const text = kept
		.map((block, index) => write([block], choices[index].style, choices[index].loose))
		.filter(Boolean)
		.join('\n\n');
	return withEnding(text, ending);
}

/** What the parser must keep to read a document back: HTML, front matter. */
function keptKinds(blocks: readonly RichTextBlock[]): {
	keepHtml: boolean;
	keepFrontMatter: boolean;
} {
	return {
		keepHtml: hasHtml(blocks),
		keepFrontMatter: blocks[0]?.type === 'frontMatter'
	};
}

/** Whether there is raw HTML anywhere in the blocks. */
function hasHtml(blocks: readonly RichTextBlock[], depth = 0): boolean {
	if (depth > MAX_DEPTH) return false;
	const inline = (nodes: readonly RichTextInline[], level: number): boolean =>
		level <= MAX_DEPTH &&
		nodes.some(
			(node) => node.type === 'html' || ('children' in node && inline(node.children, level + 1))
		);
	return blocks.some((block) => {
		switch (block.type) {
			case 'html':
				return true;
			case 'paragraph':
			case 'heading':
				return inline(block.children, depth);
			case 'blockquote':
			case 'footnoteDefinition':
				return hasHtml(block.children, depth + 1);
			case 'list':
				return block.items.some((item) => hasHtml(item, depth + 1));
			case 'table':
				return block.rows.some((row) => row.some((cell) => inline(cell, depth)));
			default:
				return false;
		}
	});
}

/** The line endings the text was read with. */
function withEnding(text: string, ending: '\r\n' | undefined): string {
	return ending ? text.replaceAll('\n', ending) : text;
}

function readsAs(
	markdown: string,
	blocks: readonly RichTextBlock[],
	article: boolean,
	keep: { keepHtml: boolean; keepFrontMatter: boolean }
): boolean {
	// Whatever link destinations the document has were allowed when it was made.
	const linkTargets = { match: () => true };
	const parsed = parseMarkdown(
		markdown,
		article ? { article, allowImage: () => true, linkTargets, ...keep } : { linkTargets, ...keep }
	);
	return sameShape(parsed.children, blocks);
}

/**
 * A code block's language and the rest of its info string, as they are written and read back.
 * The one space after the language is the writer's, as the parser leaves it out.
 */
function codeInfo(block: { lang?: string; meta?: string }): { lang: string; meta: string } {
	const lang = (block.lang ?? '').replace(/[`\s]/g, '');
	// Only after a language, on the fence's line.
	const raw = lang ? (block.meta ?? '').replace(/[\r\n]+/g, ' ').trimEnd() : '';
	return { lang, meta: /^ \S/.test(raw) ? raw.slice(1) : raw };
}

/** Whether two documents render the same, ignoring how links, mentions and tags were found. */
export function sameRichText(a: RichTextDocument, b: RichTextDocument): boolean {
	return sameShape(a.children, b.children);
}
