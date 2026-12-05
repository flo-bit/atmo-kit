import { mergeAttributes, type Editor } from '@tiptap/core';
import CodeBlock from '@tiptap/extension-code-block';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { Check, Copy } from '@sketchyicons/svelte';
import {
	CODE_LANGUAGES,
	fenceLanguage,
	PLAIN_CODE,
	resolveCodeLanguage,
	type CodeLanguage
} from '../richtext/code-languages.js';
import { MATH } from './document.js';
import { iconElement } from './dom-icon.js';
import '../articles/code-theme.css';

export type CodeBlockOptions = {
	/** Highlight code while it is written. The highlighter loads with the first code block. */
	highlight: boolean;
	/** What can be chosen and highlighted; see `codeLanguages`. */
	languages: readonly CodeLanguage[];
};

type Highlighter = typeof import('./highlight.js');

const key = new PluginKey<DecorationSet>('atmoCodeHighlight');
/** Blocks longer than this are left plain, as when reading. */
const MAX_LENGTH = 50_000;
/** A grammar that failed to load is tried again after this long, or when back online. */
const RETRY = 30_000;
const BUTTON =
	'inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-base-600 hover:bg-base-200 hover:text-base-900 focus-visible:outline-2 focus-visible:outline-accent-700 dark:text-base-400 dark:hover:bg-base-800 dark:hover:text-base-100 dark:focus-visible:outline-accent-300';

let highlighter: Promise<Highlighter> | undefined;
/** Loaded once for every editor on the page; failures are retried by the next block. */
function loadHighlighter(): Promise<Highlighter> {
	highlighter ??= import('./highlight.js').catch((error) => {
		highlighter = undefined;
		throw error;
	});
	return highlighter;
}

/** What a load brought: everything asked for, some of it, or nothing. */
type Loaded = 'all' | 'some' | 'none';

/** Decorations for one code block at `pos`, or none while what it needs is loading. */
function blockDecorations(
	node: ProseMirrorNode,
	pos: number,
	options: CodeBlockOptions,
	tools: Highlighter | undefined,
	request: (id: string, load: () => Promise<Loaded>) => void
): Decoration[] {
	const info = node.attrs.language;
	if (info === MATH || node.textContent.length > MAX_LENGTH || !node.textContent) return [];
	const choice = resolveCodeLanguage(info, options.languages);
	if (!choice) return [];
	if (!tools) {
		request('', async () => (await loadHighlighter(), 'all'));
		return [];
	}
	let name: string | undefined;
	if (choice === 'auto') {
		const auto = options.languages.filter((language) => language.auto);
		const missing = auto.filter((language) => !tools.isLoaded(language));
		if (missing.length) {
			// Those that load are used even when some do not (offline, an app's grammar failing).
			request('auto', async () => {
				const results = await Promise.allSettled(missing.map(tools.loadLanguage));
				const loaded = results.filter((result) => result.status === 'fulfilled').length;
				return loaded === results.length ? 'all' : loaded ? 'some' : 'none';
			});
			if (!auto.some((language) => tools.isLoaded(language))) return [];
		}
		name = tools.detect(
			node.textContent,
			auto.filter((language) => tools.isLoaded(language)).map((language) => language.name)
		);
	} else if (!tools.isLoaded(choice)) {
		request(choice.name, async () => (await tools.loadLanguage(choice), 'all'));
		return [];
	} else name = choice.name;
	if (!name) return [];
	try {
		return tools
			.highlight(node.textContent, name)
			.map((span) =>
				Decoration.inline(pos + 1 + span.from, pos + 1 + span.to, { class: span.class })
			);
	} catch {
		return [];
	}
}

/** The ranges of the new document a transaction changed. */
function changedRanges(tr: Transaction): [number, number][] {
	const ranges: [number, number][] = [];
	tr.mapping.maps.forEach((map, index) => {
		map.forEach((_oldStart, _oldEnd, start, end) => {
			const rest = tr.mapping.slice(index + 1);
			ranges.push([rest.map(start, -1), rest.map(end, 1)]);
		});
	});
	return ranges;
}

/**
 * Highlights code blocks with highlight.js class names, the ones `ArticleCodeBlock` is styled
 * with. Only the blocks a change touched are highlighted again.
 */
function highlightPlugin(options: CodeBlockOptions): Plugin<DecorationSet> {
	let tools: Highlighter | undefined;
	let view: EditorView | undefined;
	const pending = new Set<string>();
	/** What failed to load, with when; tried again after a while or when back online. */
	const failed = new Map<string, number>();
	let waiting = false;
	const refresh = () => {
		if (!view) return;
		// Not while an input method is composing text: then once, when it is done.
		if (view.composing) {
			if (waiting) return;
			waiting = true;
			view.dom.addEventListener(
				'compositionend',
				() =>
					setTimeout(() => {
						waiting = false;
						refresh();
					}),
				{ once: true }
			);
			return;
		}
		// Not an edit: other plugins may append to it (a trailing paragraph), unseen.
		view.dispatch(
			view.state.tr
				.setMeta(key, 'refresh')
				.setMeta('addToHistory', false)
				.setMeta('preventUpdate', true)
		);
	};
	const request = (id: string, load: () => Promise<Loaded>) => {
		if (pending.has(id)) return;
		const at = failed.get(id);
		if (at !== undefined && Date.now() - at < RETRY) return;
		pending.add(id);
		// Once something has loaded, everything is highlighted again; what did not is tried
		// again later.
		void Promise.resolve()
			.then(load)
			.then(async (loaded) => {
				if (loaded === 'all') failed.delete(id);
				else failed.set(id, Date.now());
				if (loaded === 'none') return;
				tools ??= await loadHighlighter();
				refresh();
			})
			.catch(() => failed.set(id, Date.now()))
			.finally(() => pending.delete(id));
	};
	const online = () => {
		if (!failed.size) return;
		failed.clear();
		refresh();
	};
	const all = (doc: ProseMirrorNode) => {
		const found: Decoration[] = [];
		doc.descendants((node, pos) => {
			if (node.type.name !== 'codeBlock') return true;
			found.push(...blockDecorations(node, pos, options, tools, request));
			return false;
		});
		return DecorationSet.create(doc, found);
	};
	return new Plugin<DecorationSet>({
		key,
		state: {
			init: (_, state) => all(state.doc),
			apply: (tr, old) => {
				if (tr.getMeta(key) === 'refresh') return all(tr.doc);
				if (!tr.docChanged) return old;
				let set = old.map(tr.mapping, tr.doc);
				const done = new Set<number>();
				for (const [from, to] of changedRanges(tr)) {
					const start = Math.max(0, Math.min(from, tr.doc.content.size));
					const end = Math.max(start, Math.min(to, tr.doc.content.size));
					tr.doc.nodesBetween(start, end, (node, pos) => {
						if (node.type.name !== 'codeBlock') return true;
						if (done.has(pos)) return false;
						done.add(pos);
						set = set
							.remove(set.find(pos, pos + node.nodeSize))
							.add(tr.doc, blockDecorations(node, pos, options, tools, request));
						return false;
					});
				}
				return set;
			}
		},
		view: (editorView) => {
			view = editorView;
			window.addEventListener('online', online);
			return {
				destroy: () => {
					view = undefined;
					window.removeEventListener('online', online);
				}
			};
		},
		props: { decorations: (state) => key.getState(state) }
	});
}

function option(value: string, label: string): HTMLOptionElement {
	const element = document.createElement('option');
	element.value = value;
	element.textContent = label;
	return element;
}

/** The language menu: automatic, the languages, plain text, and math for formulas. */
function languageSelect(languages: readonly CodeLanguage[]): HTMLSelectElement {
	const select = document.createElement('select');
	select.setAttribute('aria-label', 'Language');
	select.className =
		'h-7 cursor-pointer appearance-none field-sizing-content rounded-md border-0 bg-transparent bg-none px-1.5 py-0 font-sans text-xs text-base-600 hover:bg-base-200 focus:ring-0 focus-visible:outline-2 focus-visible:outline-accent-700 dark:text-base-400 dark:hover:bg-base-800 dark:focus-visible:outline-accent-300';
	select.append(option('', 'Auto'), option('text', 'Plain text'));
	for (const language of [...languages].sort((a, b) => a.label.localeCompare(b.label)))
		select.append(option(language.name, language.label));
	select.append(option(MATH, 'Math'));
	return select;
}

/** The menu's value for an info string; an unknown one gets an option of its own. */
function selectValue(select: HTMLSelectElement, info: unknown, languages: readonly CodeLanguage[]) {
	select.querySelector('[data-custom]')?.remove();
	const name = fenceLanguage(info);
	if (!name) return '';
	if (name === MATH) return MATH;
	if ((PLAIN_CODE as readonly string[]).includes(name)) return 'text';
	const choice = resolveCodeLanguage(info, languages);
	if (choice && choice !== 'auto') return choice.name;
	const custom = option(String(info), String(info));
	custom.dataset.custom = '';
	select.append(custom);
	return String(info);
}

/**
 * A code block with a language menu and a copy button, highlighted as it is written. The
 * language is the fence's info string: none is "Auto", `text` plain text, `math` a formula.
 */
export const HighlightedCodeBlock = CodeBlock.extend<CodeBlockOptions & Record<string, unknown>>({
	addOptions() {
		return { ...this.parent!(), highlight: true, languages: CODE_LANGUAGES };
	},
	addAttributes() {
		return {
			...this.parent?.(),
			// The rest of the fence's info string (```` ```js title="a.js" ````), kept as written.
			meta: { default: null, rendered: false }
		};
	},
	// The fence's info string is the author's: it becomes a class only when it is a plain name.
	renderHTML({ node, HTMLAttributes }) {
		const language = fenceLanguage(node.attrs.language);
		return [
			'pre',
			mergeAttributes(this.options.HTMLAttributes as Record<string, unknown>, HTMLAttributes),
			['code', /^[a-z0-9_+#.-]{1,40}$/.test(language) ? { class: `language-${language}` } : {}, 0]
		];
	},
	addProseMirrorPlugins() {
		return [
			...(this.parent?.() ?? []),
			...(this.options.highlight
				? [highlightPlugin(this.options as unknown as CodeBlockOptions)]
				: [])
		];
	},
	addNodeView() {
		const languages = this.options.languages as readonly CodeLanguage[];
		return ({ node, editor, getPos, view }) => {
			let current = node;
			const dom = document.createElement('div');
			dom.className = 'group/code relative';
			dom.dataset.codeBlock = '';
			const pre = document.createElement('pre');
			pre.className = 'pt-10!';
			const code = document.createElement('code');
			code.className = 'article-code';
			pre.append(code);

			const bar = document.createElement('div');
			bar.contentEditable = 'false';
			bar.className =
				'absolute inset-x-2 top-1.5 flex items-center justify-between gap-2 select-none';
			const select = languageSelect(languages);
			const copy = document.createElement('button');
			copy.type = 'button';
			copy.className = `${BUTTON} opacity-0 group-hover/code:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100`;
			let timer: ReturnType<typeof setTimeout> | undefined;
			const showCopied = (copied: boolean) => {
				copy.replaceChildren(iconElement(copied ? Check : Copy, 16));
				copy.setAttribute('aria-label', copied ? 'Copied' : 'Copy code');
				copy.title = copied ? 'Copied' : 'Copy code';
			};
			showCopied(false);
			bar.append(select, copy);
			dom.append(pre, bar);

			// Rebuilt only when the language changes, not on every keystroke.
			let shown: unknown = Symbol();
			const show = () => {
				if (current.attrs.language !== shown) {
					shown = current.attrs.language;
					select.value = selectValue(select, shown, languages);
				}
				select.disabled = !editor.isEditable;
			};
			show();
			// `setEditable` updates no node view; the menu follows the editor's attribute instead.
			const editable = new MutationObserver(() => show());
			editable.observe(view.dom, { attributeFilter: ['contenteditable'] });

			select.addEventListener('change', () => {
				const pos = getPos();
				if (typeof pos !== 'number' || !editor.isEditable) {
					shown = Symbol();
					show();
					return;
				}
				editor.view.dispatch(
					editor.state.tr.setNodeMarkup(pos, undefined, {
						...current.attrs,
						language: select.value || null
					})
				);
				focusInside(editor, pos);
			});
			copy.addEventListener('click', async () => {
				try {
					await navigator.clipboard.writeText(current.textContent);
				} catch {
					return;
				}
				showCopied(true);
				clearTimeout(timer);
				timer = setTimeout(() => showCopied(false), 1500);
			});

			return {
				dom,
				contentDOM: code,
				update: (next) => {
					if (next.type !== current.type) return false;
					current = next;
					show();
					return true;
				},
				stopEvent: (event) => event.target instanceof Node && bar.contains(event.target),
				ignoreMutation: (mutation) =>
					mutation.type !== 'selection' && !code.contains(mutation.target),
				destroy: () => {
					clearTimeout(timer);
					editable.disconnect();
				}
			};
		};
	}
});

function focusInside(editor: Editor, pos: number) {
	editor
		.chain()
		.focus()
		.setTextSelection(pos + 1)
		.run();
}
