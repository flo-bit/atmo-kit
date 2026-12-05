import { Mark, Node } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Selection } from '@tiptap/pm/state';
import { FRONT_MATTER, HTML_BLOCK, HTML_INLINE } from './document.js';

/**
 * Raw HTML and front matter are edited as their source text, like code: the editor never
 * inserts them as HTML, and writes back exactly the text they hold.
 */
function sourceBlock(name: string, attribute: string, extra: Record<string, { default: unknown }>) {
	return Node.create({
		name,
		group: 'block',
		content: 'text*',
		marks: '',
		code: true,
		defining: true,
		addAttributes: () => extra,
		parseHTML: () => [{ tag: `pre[${attribute}]`, preserveWhitespace: 'full' }],
		renderHTML: () => ['pre', { [attribute]: '', spellcheck: 'false' }, 0]
	});
}

/** Raw HTML on lines of its own (`keepHtml`). */
export const HtmlBlockNode = sourceBlock(HTML_BLOCK, 'data-html', {
	// How it stood to its neighbours, so that it is written back as it was.
	tightBefore: { default: false },
	tightAfter: { default: false }
});

/** Front matter (`keepFrontMatter`) at the start. */
export const FrontMatterNode = sourceBlock(FRONT_MATTER, 'data-front-matter', {
	tightAfter: { default: false }
});

/**
 * An HTML tag or comment in a line (`keepHtml`): its source text, marked. Typing inside it
 * edits the tag; typing at its edges does not.
 */
export const HtmlInlineMark = Mark.create({
	name: HTML_INLINE,
	code: true,
	inclusive: false,
	excludes: 'code math',
	// Read before inline code, which is also a `code` element.
	priority: 101,
	parseHTML: () => [{ tag: 'code[data-html]', priority: 60 }],
	renderHTML: () => ['code', { 'data-html': '', spellcheck: 'false' }, 0]
});

/** Where the text of a document starts: after its front matter. */
export function firstTextPosition(doc: ProseMirrorNode): number | undefined {
	const first = doc.firstChild;
	if (first?.type.name !== FRONT_MATTER) return undefined;
	return Selection.findFrom(doc.resolve(first.nodeSize), 1, true)?.from;
}
