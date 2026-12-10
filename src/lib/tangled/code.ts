import type { HighlightSpan } from '../editor/highlight.js';
import {
	CODE_LANGUAGES,
	PLAIN_CODE,
	resolveCodeLanguage,
	type CodeLanguage
} from '../richtext/code-languages.js';

/** A piece of a line, with the highlight.js classes around it. */
export type CodePiece = { text: string; class?: string };

/** Longer code is shown plain: highlighting it would hold up the page. */
export const MAX_HIGHLIGHT_LENGTH = 32_000;
/** Guessing the language is slow and unreliable on long text. */
export const MAX_GUESS_LENGTH = 4000;

/**
 * How a file is highlighted, by its name: a language Kit knows (by extension, or a name such as
 * `Dockerfile`), `'auto'` to guess for a name without an extension, or none (plain text).
 */
export function codeLanguageOf(
	path: string | undefined,
	language?: string
): CodeLanguage | 'auto' | undefined {
	if (language) {
		const named = resolveCodeLanguage(language);
		return named === 'auto' ? undefined : named;
	}
	const name = (path ?? '').split('/').pop()?.toLowerCase() ?? '';
	const special = CODE_LANGUAGES.find((known) => known.name === name);
	if (special) return special;
	const dot = name.lastIndexOf('.');
	if (dot <= 0) return name ? 'auto' : undefined;
	const extension = name.slice(dot + 1);
	if ((PLAIN_CODE as readonly string[]).includes(extension) || extension === 'log')
		return undefined;
	const found = resolveCodeLanguage(extension);
	return found === 'auto' ? undefined : found;
}

/** The lines of `code`, each a list of pieces cut where the highlighted spans begin and end. */
export function codeLines(code: string, spans: readonly HighlightSpan[] = []): CodePiece[][] {
	const lines: CodePiece[][] = [];
	let offset = 0;
	let next = 0;
	for (const line of code.split('\n')) {
		const end = offset + line.length;
		const pieces: CodePiece[] = [];
		let at = offset;
		while (next < spans.length && spans[next].to <= offset) next++;
		for (let index = next; index < spans.length && spans[index].from < end; index++) {
			const span = spans[index];
			const from = Math.max(span.from, offset);
			const to = Math.min(span.to, end);
			if (from > at) pieces.push({ text: code.slice(at, from) });
			if (to > from) pieces.push({ text: code.slice(from, to), class: span.class });
			at = Math.max(at, to);
		}
		if (at < end) pieces.push({ text: code.slice(at, end) });
		lines.push(pieces);
		offset = end + 1;
	}
	return lines;
}
