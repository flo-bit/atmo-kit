import { Node } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';
import { FRONT_MATTER, HTML_BLOCK, HTML_INLINE } from './document.js';

export type SourceNodeOptions = {
	/** Opens the source of the node at this position for editing. */
	edit: (position: number) => void;
};

const SOURCE_TYPES = [HTML_BLOCK, HTML_INLINE, FRONT_MATTER];

/** Enter on a selected source node opens its source. */
function enterEdits(options: SourceNodeOptions, name: string) {
	return {
		Enter: ({
			editor
		}: {
			editor: { state: { selection: unknown }; isEditable: boolean };
		}): boolean => {
			const { selection } = editor.state;
			if (!(selection instanceof NodeSelection) || selection.node.type.name !== name) return false;
			if (editor.isEditable) options.edit(selection.from);
			return true;
		}
	};
}

/**
 * Raw HTML or front matter shown as its source, which the editor never inserts as HTML. It is
 * an atom: it is selected, moved, copied and deleted whole, and its source is edited in a
 * dialog. The source is the text content of the element, never its markup.
 */
function sourceView(
	tag: 'pre' | 'code',
	attribute: string,
	options: SourceNodeOptions,
	label: string
) {
	return ({
		node,
		editor,
		getPos
	}: {
		node: { type: unknown; attrs: Record<string, unknown> };
		editor: { isEditable: boolean };
		getPos: () => number | undefined;
	}) => {
		let current = node;
		const dom = document.createElement(tag);
		dom.setAttribute(attribute, '');
		dom.contentEditable = 'false';
		dom.title = label;
		const show = () => {
			dom.textContent = String(current.attrs.value ?? '');
		};
		show();
		dom.addEventListener('click', () => {
			const pos = getPos();
			if (typeof pos === 'number' && editor.isEditable) options.edit(pos);
		});
		return {
			dom,
			update: (next: typeof node) => {
				if (next.type !== current.type) return false;
				current = next;
				show();
				return true;
			},
			ignoreMutation: () => true
		};
	};
}

/** Raw HTML on lines of its own (`keepHtml`), shown as its source. */
export const HtmlBlockNode = Node.create<SourceNodeOptions>({
	name: HTML_BLOCK,
	group: 'block',
	atom: true,
	selectable: true,
	draggable: true,
	addOptions: () => ({ edit: () => {} }),
	addAttributes: () => ({
		value: { default: '' },
		// How it stood to its neighbours, so that it is written back as it was.
		tightBefore: { default: false },
		tightAfter: { default: false }
	}),
	parseHTML: () => [
		{
			tag: 'pre[data-html]',
			getAttrs: (element) => ({ value: element.textContent ?? '' })
		}
	],
	renderHTML: ({ node }) => ['pre', { 'data-html': '' }, String(node.attrs.value ?? '')],
	renderText: ({ node }) => String(node.attrs.value ?? ''),
	addKeyboardShortcuts() {
		return enterEdits(this.options, HTML_BLOCK);
	},
	addNodeView() {
		return sourceView('pre', 'data-html', this.options, 'HTML');
	}
});

/** An HTML tag or comment in a line (`keepHtml`), shown as its source. */
export const HtmlInlineNode = Node.create<SourceNodeOptions>({
	name: HTML_INLINE,
	group: 'inline',
	inline: true,
	atom: true,
	selectable: true,
	draggable: true,
	addOptions: () => ({ edit: () => {} }),
	addAttributes: () => ({ value: { default: '' } }),
	parseHTML: () => [
		{
			tag: 'code[data-html]',
			getAttrs: (element) => ({ value: element.textContent ?? '' })
		}
	],
	renderHTML: ({ node }) => ['code', { 'data-html': '' }, String(node.attrs.value ?? '')],
	renderText: ({ node }) => String(node.attrs.value ?? ''),
	addKeyboardShortcuts() {
		return enterEdits(this.options, HTML_INLINE);
	},
	addNodeView() {
		return sourceView('code', 'data-html', this.options, 'HTML');
	}
});

/** Front matter (`keepFrontMatter`), shown as its source at the start. */
export const FrontMatterNode = Node.create<SourceNodeOptions>({
	name: FRONT_MATTER,
	group: 'block',
	atom: true,
	selectable: true,
	addOptions: () => ({ edit: () => {} }),
	addAttributes: () => ({ value: { default: '' }, tightAfter: { default: false } }),
	parseHTML: () => [
		{
			tag: 'pre[data-front-matter]',
			getAttrs: (element) => ({ value: element.textContent ?? '' })
		}
	],
	renderHTML: ({ node }) => ['pre', { 'data-front-matter': '' }, String(node.attrs.value ?? '')],
	renderText: ({ node }) => String(node.attrs.value ?? ''),
	addKeyboardShortcuts() {
		return enterEdits(this.options, FRONT_MATTER);
	},
	addNodeView() {
		return sourceView('pre', 'data-front-matter', this.options, 'Front matter');
	}
});

export function isSourceNode(name: string | undefined): boolean {
	return !!name && SOURCE_TYPES.includes(name);
}
