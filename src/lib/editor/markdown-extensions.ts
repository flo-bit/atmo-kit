import { Extension, InputRule, mergeAttributes, type AnyExtension } from '@tiptap/core';
import Code from '@tiptap/extension-code';
import CodeBlock from '@tiptap/extension-code-block';
import Link, { type LinkOptions } from '@tiptap/extension-link';
import StarterKit from '@tiptap/starter-kit';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { safeHttpUrl } from '../urls.js';
import {
	isKeptTarget,
	keptLink,
	linkTargetHref,
	type LinkTargets
} from '../richtext/link-targets.js';
import { articleExtensions } from './article-extensions.js';
import { codeLanguages, type CodeLanguage } from '../richtext/code-languages.js';

/**
 * Typing `[label](https://…)` makes a link, like the other Markdown shortcuts, and so does a
 * relative one (`[label](/docs)`); with `linkTargets`, also `[label](at://…)` and the like.
 */
const MarkdownLink = Extension.create<{ linkTargets?: LinkTargets }>({
	name: 'markdownLink',
	addOptions: () => ({ linkTargets: undefined }),
	addInputRules() {
		const targets = this.options.linkTargets;
		return [
			new InputRule({
				// A scheme, or a path that is plainly one: `[note](see)` stays text.
				find: /\[([^[\]\n]+)\]\(((?:[a-z][a-z0-9+.-]*:|\/|#|\?|\.\.?\/)[^\s()]*)\)$/i,
				handler: ({ state, range, match }) => {
					const href = keptLink(match[2], targets);
					const link = state.schema.marks.link;
					if (!href || !link) return null;
					state.tr
						.replaceWith(range.from, range.to, state.schema.text(match[1], [link.create({ href })]))
						.removeStoredMark(link);
				}
			})
		];
	}
});

/**
 * The blocks and formatting of the kit's Markdown: headings, lists, quotes, code, rules, bold,
 * italic, strikethrough, inline code and links, with their usual typing shortcuts.
 */
const align = {
	align: {
		default: null,
		parseHTML: (element: HTMLElement) => element.style.textAlign || null,
		renderHTML: (attributes: { align?: string | null }) =>
			attributes.align ? { style: `text-align: ${attributes.align}` } : {}
	}
};

/** Tables as Markdown has them: one line of text per cell, no merged or resized cells. */
function tableExtensions(): AnyExtension[] {
	return [
		Table.configure({ resizable: false, allowTableNodeSelection: true }),
		TableRow,
		// The inherited colspan, rowspan and colwidth stay: the table map is built from them.
		TableHeader.extend({
			content: 'paragraph',
			addAttributes() {
				return { ...this.parent?.(), ...align };
			}
		}),
		TableCell.extend({
			content: 'paragraph',
			addAttributes() {
				return { ...this.parent?.(), ...align };
			}
		})
	];
}

type TargetLinkOptions = LinkOptions & { linkTargets?: LinkTargets };

/**
 * Links to HTTP(S), to the app's `linkTargets` and relative links. Such a target is never an
 * `href` by itself: the link gets what the app's `href` (or `relative`) makes of it, or none,
 * and keeps the target in `data-link-target`.
 */
const TargetLink = Link.extend<TargetLinkOptions>({
	addOptions() {
		return { ...this.parent!(), linkTargets: undefined };
	},
	addAttributes() {
		const targets = this.options.linkTargets;
		return {
			...this.parent?.(),
			// Read after `parseHTML`'s rules and merged over them, so the target is read here too:
			// from `data-link-target` when the app allows it, never from the rendered `href`.
			href: {
				default: null,
				parseHTML: (element: HTMLElement) => {
					const target = element.getAttribute('data-link-target');
					if (isKeptTarget(target, targets)) return target;
					return safeHttpUrl(element.getAttribute('href')) ?? null;
				}
			}
		};
	},
	parseHTML() {
		const targets = this.options.linkTargets;
		return [
			{
				tag: 'a[data-link-target]',
				getAttrs: (element) => {
					const url = element.getAttribute('data-link-target');
					return isKeptTarget(url, targets) ? { href: url } : false;
				}
			},
			{
				tag: 'a[href]',
				getAttrs: (element) => (safeHttpUrl(element.getAttribute('href')) ? null : false)
			}
		];
	},
	renderHTML({ HTMLAttributes }) {
		const targets = this.options.linkTargets;
		const url = HTMLAttributes.href;
		if (isKeptTarget(url, targets)) {
			const href = linkTargetHref(url, targets);
			// A new tab and `rel` only for a web address; an app route opens in place.
			const external = !!href && !!safeHttpUrl(href);
			const attributes = mergeAttributes(this.options.HTMLAttributes, HTMLAttributes);
			return [
				'a',
				{
					...attributes,
					href,
					target: external ? attributes.target : null,
					rel: external ? attributes.rel : null,
					'data-link-target': url
				},
				0
			];
		}
		return [
			'a',
			mergeAttributes(this.options.HTMLAttributes, {
				...HTMLAttributes,
				href: safeHttpUrl(url) ?? null
			}),
			0
		];
	}
});

/** A code block that keeps the rest of its fence's info string, like the article one. */
const PlainCodeBlock = CodeBlock.extend({
	addAttributes() {
		return { ...this.parent?.(), meta: { default: null, rendered: false } };
	}
});

export function markdownExtensions(
	article = false,
	linkTargets?: LinkTargets,
	code: { highlight?: boolean; extra?: readonly CodeLanguage[] } = {}
): AnyExtension[] {
	return [
		StarterKit.configure({
			underline: false,
			code: false,
			// Article Markdown brings a list item that can carry a task's box, and its own quote
			// and code block.
			...(article ? { listItem: false as const, blockquote: false as const } : {}),
			codeBlock: false,
			link: false
		}),
		TargetLink.configure({
			openOnClick: false,
			autolink: false,
			linkOnPaste: false,
			isAllowedUri: (url) => !!keptLink(url, linkTargets),
			HTMLAttributes: { rel: 'noopener noreferrer nofollow ugc', target: '_blank' },
			linkTargets
		}),
		MarkdownLink.configure({ linkTargets }),
		// Inline code keeps the link and formatting around it, as Markdown does (`**\`x\`**`,
		// ``[`x`](…)``). Tiptap's own excludes every other mark.
		// Last among the marks, so that it is drawn innermost: `<strong><code>`.
		Code.extend({ excludes: article ? 'code math' : 'code', priority: 50 }),
		...(article ? [] : [PlainCodeBlock]),
		...(article
			? [
					...tableExtensions(),
					...articleExtensions({
						highlight: code.highlight ?? true,
						languages: codeLanguages(code.extra)
					})
				]
			: [])
	];
}
