<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Editor, type AnyExtension, type JSONContent } from '@tiptap/core';
	import Document from '@tiptap/extension-document';
	import Paragraph from '@tiptap/extension-paragraph';
	import Text from '@tiptap/extension-text';
	import HardBreak from '@tiptap/extension-hard-break';
	import History from '@tiptap/extension-history';
	import Placeholder from '@tiptap/extension-placeholder';
	import Mention from '@tiptap/extension-mention';
	import type { ActorSearch } from './login/types.js';
	import { DetectedTokens } from '../editor/detect-plugin.js';
	import {
		bareEmbedTarget,
		bareUrl,
		documentToEditor,
		editorToDocument,
		FRONT_MATTER,
		HTML_BLOCK,
		HTML_INLINE,
		IMAGE,
		LINK_EMBED,
		markdownFacets
	} from '../editor/document.js';
	import { embedCurrentParagraph, LinkEmbedNode } from '../editor/link-embed-node.js';
	import { ImageNode } from '../editor/image-node.js';
	import { FrontMatterNode, HtmlBlockNode, HtmlInlineNode } from '../editor/html-nodes.js';
	import { safeHttpUrl } from '../urls.js';
	import { linkEmbedOptions, selectLinkEmbeds } from '../embeds/context.js';
	import { resolveLinkEmbed } from '../embeds/resolve.js';
	import type { LinkEmbed } from '../embeds/types.js';
	import { parsePlainText } from '../richtext/plain.js';
	import { bareLinkTarget, type LinkTargets } from '../richtext/link-targets.js';
	import { isBareAtUri, type MarkdownFallback } from '../richtext/document.js';
	import type { RichTextDocument } from '../richtext/document.js';
	import { flushOnLeave } from '../editor/defer.js';
	import type { CodeLanguage } from '../richtext/code-languages.js';
	import type { EditorCommand } from '../editor/article-commands.js';
	import { mentionSuggestions } from '../social/mention-suggestions.svelte.js';
	import type { PreferredSocialClient } from '../social/preferred-client.js';
	import { editorJsonToBlueskyPost, type Facet } from '../social/richtext.js';
	import { cn } from '../utils.js';

	export type RichTextEditorContent = {
		/** The text to store: Markdown source with `markdown`, otherwise plain text. */
		text: string;
		/**
		 * Links, hashtags and the mentions picked from suggestions, as byte ranges of `text`.
		 * Handles typed without picking a suggestion have no DID yet.
		 */
		facets: Facet[];
		json: JSONContent;
	};

	/** Image support for article Markdown. */
	export type RichTextEditorImages = {
		/**
		 * Store a pasted, dropped or picked file and return the destination to write in the
		 * Markdown: a URL, or the app's own reference such as `local:1`.
		 */
		upload?: (file: File) => Promise<string>;
		/** The address to load a destination from, for those that are not HTTP(S). */
		src?: (url: string) => string | undefined;
	};

	export type RichTextEditorProps = {
		/** Markdown source with `markdown`, otherwise plain text. */
		value?: string;
		/** The stored facets of `value`, so that existing mentions keep their DIDs. */
		facets?: unknown;
		editor?: Editor | null;
		label: string;
		placeholder?: string;
		/**
		 * Notion-like editing of the kit's Markdown: type `# `, `- `, `> `, `**bold**` and so on
		 * and see the result. Without it the text is plain, as in a post. `'article'` is standard
		 * Markdown for long-form writing: newlines inside a paragraph wrap, and images and tables
		 * are kept. Parse and write such text with `article` too.
		 */
		markdown?: boolean | 'article';
		/** With `markdown="article"`: how images are stored and loaded. */
		images?: RichTextEditorImages;
		/**
		 * With `markdown="article"`: a menu of blocks on typing `/`, formatting and links for
		 * selected text (Cmd/Ctrl+K edits a link), and on touch screens a toolbar above the keyboard.
		 */
		menus?: boolean;
		/**
		 * With `menus`: the app's own commands, after the kit's in the `/` menu (found by label,
		 * `id` and `keywords`) and in the touch toolbar. Read when the menu opens.
		 */
		commands?: readonly EditorCommand[];
		/**
		 * Show an embeddable link alone on its line as its embed, as `RichText` does: `true` for
		 * the app's embeds (see `setLinkEmbeds`) or an explicit list.
		 */
		embeds?: boolean | readonly LinkEmbed[];
		/**
		 * With `markdown`: link destinations to keep besides HTTP(S), such as at-URIs of the app's
		 * records, as `RichText` and the parser take them. They can be typed, pasted and entered
		 * in the link dialog, and are written to the Markdown as they are. In the editor such a
		 * link gets what `href` returns (or none) and carries the target in `data-link-target`.
		 * Read once, when the editor is created.
		 */
		linkTargets?: LinkTargets;
		/**
		 * With `markdown="article"`: highlight code blocks while they are written, as
		 * `ArticleCodeBlock` shows them (on by default). The highlighter and each language load
		 * with the first block that needs them. Read once, when the editor is created.
		 */
		highlightCode?: boolean;
		/** Languages to offer and highlight besides `CODE_LANGUAGES`; read once. */
		codeLanguages?: readonly CodeLanguage[];
		/**
		 * With `markdown`: write a long text to `value` (and call `onupdate`) once typing pauses
		 * instead of on every keystroke. Off by default. When on, `value` can be behind: call
		 * `flush()` (it returns the text) before reading it in a save, export, `beforeNavigate`
		 * or `onDestroy`. The editor writes by itself on blur, on Ctrl, Cmd and Alt shortcuts, and
		 * on `visibilitychange`, `beforeunload`, `pagehide` and `popstate` before handlers the
		 * page added after the editor's code loaded (not SvelteKit's own, nor earlier ones).
		 * Read once, when the editor is created.
		 */
		deferUpdates?: boolean;
		/**
		 * With `markdown`: called when the editor is given a text it cannot keep as written: the
		 * parser gave up on part of it (`parseMarkdown`'s `fallbacks`), or the editor would write
		 * it back differently (`{ reason: 'editor' }`), and when an edit takes the text past the
		 * parser's limits. Return `true` to edit it anyway. Otherwise the editor shows it
		 * read-only and writes nothing back, so the app can offer its source instead. Without
		 * this, such text is edited as it was read. Read once, when the editor is created.
		 */
		onincomplete?: (fallbacks: MarkdownFallback[]) => boolean | void;
		/**
		 * With `markdown="article"`: keep raw HTML as written, as `parseMarkdown`'s `keepHtml`
		 * does. A block is shown as its source in a box, a tag in a line as a chip; clicking one
		 * (or Enter) edits its source. Never inserted as HTML. Read once.
		 */
		keepHtml?: boolean;
		/** With `markdown="article"`: keep front matter as written, edited like HTML. Read once. */
		keepFrontMatter?: boolean;
		/** With `markdown`: write a text with `\r\n` line endings back with them. Read once. */
		keepLineEndings?: boolean;
		singleLine?: boolean;
		disabled?: boolean;
		/** Enables @-mention suggestions. */
		searchActors?: ActorSearch;
		socialClient?: PreferredSocialClient | null;
		onupdate?: (content: RichTextEditorContent) => void;
		class?: string;
	};

	let {
		value = $bindable(''),
		facets,
		editor = $bindable<Editor | null>(null),
		label,
		placeholder = '',
		markdown = false,
		images,
		menus = false,
		commands,
		embeds = false,
		linkTargets,
		highlightCode = true,
		codeLanguages: extraLanguages,
		deferUpdates = false,
		onincomplete,
		keepHtml = false,
		keepFrontMatter = false,
		keepLineEndings = false,
		singleLine = false,
		disabled = false,
		searchActors,
		socialClient,
		onupdate,
		class: className
	}: RichTextEditorProps = $props();

	const id = $props.id();
	const embedContext = linkEmbedOptions();
	let embedList = $derived(singleLine ? [] : selectLinkEmbeds(embeds, embedContext()));
	const isEmbed = (url: string) => !!resolveLinkEmbed(url, embedList);

	let host = $state<HTMLDivElement>();
	let element: HTMLDivElement;
	/** The text the editor's content stands for; `value` differing from it is an outside change. */
	let current = untrack(() => value);
	/** The facets the content was loaded with, to notice when they arrive or change later. */
	let currentFacets = untrack(() => JSON.stringify(facets ?? null));
	/** Loaded with the Markdown blocks, so plain-text editors never download them. */
	let markdownTools: typeof import('../editor/markdown.js') | undefined;
	/** Loaded with the menus, for the editors that have them. */
	let menuTools = $state.raw<typeof import('../editor/article-menus.js')>();
	let picker = $state<HTMLInputElement>();

	const article = untrack(() => markdown === 'article');
	const withMenus = untrack(() => article && menus);
	const targets = untrack(() => linkTargets);
	/** What the parser keeps as written; HTML and front matter only in article Markdown. */
	const keep = untrack(() => ({
		keepHtml: article && keepHtml,
		keepFrontMatter: article && keepFrontMatter,
		keepLineEndings: !!markdown && keepLineEndings
	}));
	/** The line endings of the text last given, written back with it. */
	let lineEnding: RichTextDocument['lineEnding'];
	const code = untrack(() => ({ highlight: highlightCode, extra: extraLanguages }));
	/** What the menus' commands can use; read when a command runs. */
	const commandContext = {
		get pickImages() {
			return images?.upload && !disabled && !refused ? () => picker?.click() : undefined;
		},
		linkTargets: targets,
		get commands() {
			return commands;
		}
	};
	const imageSrc = (url: string) => safeHttpUrl(url) ?? images?.src?.(url);

	/** The dialog for an image's description and caption, loaded when one is first opened. */
	let ImageDialog = $state.raw<typeof import('../editor/ImageDialog.svelte').default>();
	let imageOpen = $state(false);
	/** The image the dialog is about. */
	let image = $state.raw<{ position: number; url: string; alt: string; title: string }>();

	function editImage(position: number): void {
		if (!editor || editor.isDestroyed || !editor.isEditable) return;
		if (position < 0 || position > editor.state.doc.content.size) return;
		const node = editor.state.doc.nodeAt(position);
		if (node?.type.name !== IMAGE) return;
		editor.commands.setNodeSelection(position);
		image = {
			position,
			url: String(node.attrs.url ?? ''),
			alt: String(node.attrs.alt ?? ''),
			title: String(node.attrs.title ?? '')
		};
		imageOpen = true;
		if (!ImageDialog)
			void import('../editor/ImageDialog.svelte').then(
				(module) => (ImageDialog = module.default),
				() => (imageOpen = false)
			);
	}
	/** Applies `change` to the image the dialog is about, if it is still where it was. */
	function withImage(
		change: (position: number, attrs: Record<string, unknown>, size: number) => void
	): void {
		if (!image || !editor || editor.isDestroyed || !editor.isEditable) return;
		if (image.position < 0 || image.position > editor.state.doc.content.size) return;
		const node = editor.state.doc.nodeAt(image.position);
		if (node?.type.name !== IMAGE || node.attrs.url !== image.url) return;
		change(image.position, node.attrs, node.nodeSize);
	}

	/** The dialog for the source of HTML or front matter, loaded when one is first opened. */
	let SourceDialog = $state.raw<typeof import('../editor/SourceDialog.svelte').default>();
	let sourceOpen = $state(false);
	/** The node the dialog is about. */
	let source = $state.raw<{ position: number; type: string; value: string }>();
	const SOURCE_TITLES: Record<string, string> = {
		[HTML_BLOCK]: 'HTML',
		[HTML_INLINE]: 'HTML',
		[FRONT_MATTER]: 'Front matter'
	};

	function editSource(position: number): void {
		if (!editor || editor.isDestroyed || !editor.isEditable) return;
		if (position < 0 || position > editor.state.doc.content.size) return;
		const node = editor.state.doc.nodeAt(position);
		if (!node || !SOURCE_TITLES[node.type.name]) return;
		editor.commands.setNodeSelection(position);
		source = { position, type: node.type.name, value: String(node.attrs.value ?? '') };
		sourceOpen = true;
		if (!SourceDialog)
			void import('../editor/SourceDialog.svelte').then(
				(module) => (SourceDialog = module.default),
				() => (sourceOpen = false)
			);
	}
	/** Applies `change` to the node the dialog is about, if it is still where it was. */
	function withSource(
		change: (position: number, attrs: Record<string, unknown>, size: number) => void
	): void {
		if (!source || !editor || editor.isDestroyed || !editor.isEditable) return;
		if (source.position < 0 || source.position > editor.state.doc.content.size) return;
		const node = editor.state.doc.nodeAt(source.position);
		if (node?.type.name !== source.type || node.attrs.value !== source.value) return;
		change(source.position, node.attrs, node.nodeSize);
	}

	function parse(text: string, textFacets?: unknown): RichTextDocument {
		return markdownTools
			? markdownTools.parseMarkdown(text, {
					facets: textFacets,
					detectLinks: true,
					article,
					allowImage: (url) => !!images?.src?.(url),
					linkTargets: targets,
					...keep
				})
			: parsePlainText(text, { facets: textFacets });
	}

	function content(document: RichTextDocument): JSONContent {
		const json = documentToEditor(document, embedList.length ? isEmbed : undefined);
		// Leave somewhere to type after a trailing embed, image, table or source box.
		const last = json.content?.at(-1)?.type;
		if (
			last === LINK_EMBED ||
			last === IMAGE ||
			last === 'table' ||
			last === HTML_BLOCK ||
			last === FRONT_MATTER
		)
			json.content!.push({ type: 'paragraph' });
		return json;
	}

	function load(text: string, textFacets?: unknown): JSONContent {
		return content(parse(text, textFacets));
	}

	const checkIncomplete = untrack(() => onincomplete);
	/** Set when the app declined to edit a text the editor cannot keep: nothing is written. */
	let refused = $state(false);

	/** Loads a text the app gave, asking the app first when it cannot be kept as written. */
	function open(text: string, textFacets?: unknown): JSONContent {
		const document = parse(text, textFacets);
		lineEnding = document.lineEnding;
		const json = content(document);
		refused = false;
		if (!checkIncomplete || !markdownTools || !text) return json;
		const fallbacks = document.fallbacks ? [...document.fallbacks] : [];
		if (!fallbacks.length && !keeps(document, json)) fallbacks.push({ reason: 'editor' });
		if (fallbacks.length) refused = !ask(fallbacks);
		// Edited anyway: the editor itself may still write the text differently, which is asked
		// about on its own.
		if (
			!refused &&
			fallbacks.length &&
			fallbacks.at(-1)?.reason !== 'editor' &&
			!keeps(document, json)
		)
			refused = !ask([{ reason: 'editor' }]);
		return json;
	}

	/**
	 * Whether the editor keeps a document: its content means the same, and so does the Markdown
	 * the editor writes from it once read again.
	 */
	function keeps(document: RichTextDocument, json: JSONContent): boolean {
		const tools = markdownTools!;
		const edited = editorToDocument(json, targets);
		if (!tools.sameRichText(document, edited)) return false;
		const written = tools.richTextToMarkdown({ ...edited, lineEnding }, { article });
		return tools.sameRichText(document, parse(written));
	}

	function ask(fallbacks: MarkdownFallback[]): boolean {
		try {
			return checkIncomplete?.(fallbacks) === true;
		} catch {
			return false;
		}
	}

	function read(json: JSONContent): RichTextEditorContent {
		if (!markdownTools) return { ...editorJsonToBlueskyPost(json), json };
		const text = markdownTools.richTextToMarkdown(
			{ ...editorToDocument(json, targets), lineEnding },
			{ article }
		);
		return { text, facets: markdownFacets(text, json), json };
	}

	/** With `deferUpdates`: a slow text is written once typing pauses. */
	const defer = untrack(() => !!markdown && deferUpdates);
	/** A text this long counts as slow before it was first written. */
	const LONG = 50_000;
	/**
	 * Slow writes in a row; from two on, the text is written once typing pauses. Two, so that
	 * one pause of the browser (garbage collection) does not hold back the next keystroke.
	 */
	const initialSlow = (text: string) => (text.length > LONG ? 2 : 0);
	let slow = untrack(() => initialSlow(value));
	let pending: Editor | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let since = 0;
	const SLOW = 24;
	const PAUSE = 400;
	const MAX_WAIT = 2000;

	function write(instance: Editor): void {
		if (refused) return;
		const start = performance.now();
		const content = read(instance.getJSON());
		slow = performance.now() - start >= SLOW ? slow + 1 : 0;
		current = content.text;
		value = content.text;
		onupdate?.(content);
		// The text is written as it is; read again, the parser would give up on it.
		const limit = checkIncomplete && markdownTools?.markdownLimit(content.text, article);
		if (limit && !ask([limit])) refused = true;
	}

	function changed(instance: Editor): void {
		if (!defer || slow < 2) return write(instance);
		pending = instance;
		since ||= performance.now();
		clearTimeout(timer);
		const wait = Math.max(0, Math.min(PAUSE, since + MAX_WAIT - performance.now()));
		timer = setTimeout(flush, wait);
	}

	/**
	 * Whether the editor shows a text it does not write, because `onincomplete` declined it.
	 * Images cannot be added then; an app disables its own controls that change the text.
	 */
	export function isRefused(): boolean {
		return refused;
	}

	/**
	 * Writes `value` and calls `onupdate` now if an edit is waiting (only with `deferUpdates`),
	 * and returns the text. Call it before reading `value` to save.
	 */
	export function flush(): string {
		clearTimeout(timer);
		timer = undefined;
		since = 0;
		const instance = pending;
		pending = undefined;
		if (instance && !instance.isDestroyed) write(instance);
		return current;
	}

	function imageFiles(data: DataTransfer | null | undefined): File[] {
		return article && images?.upload
			? Array.from(data?.files ?? []).filter((file) => file.type.startsWith('image/'))
			: [];
	}

	/** Store files with `images.upload` and insert them at `position`, or at the cursor. */
	export async function insertImages(files: readonly File[], position?: number): Promise<void> {
		const upload = images?.upload;
		// Nothing is stored for a text the editor does not write.
		if (!editor || !article || !upload || disabled || refused) return;
		const instance = editor;
		// A file the app could not store is left out; telling the user is up to `upload`.
		const stored = (await Promise.allSettled(files.map((file) => upload(file)))).flatMap(
			(result) =>
				result.status === 'fulfilled' && result.value
					? [{ type: IMAGE, attrs: { url: result.value, alt: '', title: '' } }]
					: []
		);
		if (instance.isDestroyed || !stored.length || refused || !instance.isEditable) return;
		const at = Math.min(position ?? instance.state.selection.to, instance.state.doc.content.size);
		instance.chain().focus().insertContentAt(at, stored).run();
	}

	function paste(instance: Editor, text: string): void {
		if (singleLine) {
			const cleaned = text.replace(/[\r\n]+/g, ' ');
			if (cleaned) instance.commands.insertContent({ type: 'text', text: cleaned });
			return;
		}
		const normalized = text.replace(/\r\n?/g, '\n');
		if (!normalized) return;
		if (instance.isActive('codeBlock')) {
			instance.view.dispatch(instance.state.tr.insertText(normalized));
			return;
		}
		const url =
			bareUrl(normalized) ?? (markdownTools ? bareLinkTarget(normalized, targets) : undefined);
		const { empty, $from: from } = instance.state.selection;
		if (url && !empty && instance.schema.marks.link) {
			instance.commands.setLink({ href: url });
			return;
		}
		// A URL, or an at-URI that an embed takes; an at-URI is never made a link.
		const target = bareEmbedTarget(normalized);
		if (target && empty && !from.parent.content.size && embedList.length && isEmbed(target)) {
			// Typed first, so that undo turns the embed back into its link.
			instance.view.dispatch(instance.state.tr.insertText(target));
			embedCurrentParagraph(instance, isEmbed);
			return;
		}
		if (url && !bareUrl(normalized)) {
			// An app's own target is a link to itself, labeled with it.
			instance.commands.insertContent({
				type: 'text',
				text: url,
				marks: [{ type: 'link', attrs: { href: url } }]
			});
			return;
		}
		// Inside a sentence a link stays a link, and an at-URI text. Other text with a colon
		// (`note:**bold**`) is Markdown like any other.
		if (
			target &&
			(bareUrl(normalized) || isBareAtUri(normalized) || (embedList.length && isEmbed(target)))
		) {
			instance.commands.insertContent({ type: 'text', text: normalized.trim() });
			return;
		}
		const { doc, selection } = instance.state;
		// Front matter only where it is front matter, at the start of a text that has none, and
		// as its source in a code block elsewhere.
		const first = doc.firstChild;
		const atStart =
			selection.from <= 1 && (first?.type.name !== FRONT_MATTER || selection.to >= first.nodeSize);
		const content = (load(normalized).content ?? []).map((node) =>
			node.type === FRONT_MATTER && !atStart
				? {
						type: 'codeBlock',
						attrs: { language: null },
						content: [{ type: 'text', text: String(node.attrs?.value ?? '') }]
					}
				: node
		);
		// Text for the current line joins it instead of splitting it.
		instance.commands.insertContent(
			content.length === 1 && content[0].type === 'paragraph' ? (content[0].content ?? []) : content
		);
	}

	const linkClass = 'text-accent-700 dark:text-accent-300';
	const editorClass =
		'min-h-[1.5em] outline-none break-words [&_p.is-editor-empty:first-child]:before:content-[attr(data-placeholder)] [&_p.is-editor-empty:first-child]:before:text-base-600 dark:[&_p.is-editor-empty:first-child]:before:text-base-400 [&_p.is-editor-empty:first-child]:before:float-left [&_p.is-editor-empty:first-child]:before:pointer-events-none [&_p.is-editor-empty:first-child]:before:h-0 [&_[data-link-embed]]:whitespace-normal [&_.ProseMirror-selectednode]:rounded-ui [&_.ProseMirror-selectednode]:outline-2 [&_.ProseMirror-selectednode]:outline-offset-2 [&_.ProseMirror-selectednode]:outline-accent-700 dark:[&_.ProseMirror-selectednode]:outline-accent-300';
	// The same look as `RichText`, so that what is typed is what will be shown.
	// Nothing here reaches into an embed, which brings its own lists, links and code.
	const markdownClass =
		'space-y-3 leading-relaxed whitespace-pre-wrap [&_strong:not([data-link-embed]_*)]:font-semibold [&_h1:not([data-link-embed]_*)]:text-xl [&_h2:not([data-link-embed]_*)]:text-lg [&_:is(h1,h2,h3,h4,h5,h6):not([data-link-embed]_*)]:leading-snug [&_:is(h1,h2,h3,h4,h5,h6):not([data-link-embed]_*)]:font-semibold [&_blockquote:not([data-link-embed]_*)]:space-y-3 [&_blockquote:not([data-link-embed]_*)]:border-l-2 [&_blockquote:not([data-link-embed]_*)]:border-base-300 [&_blockquote:not([data-link-embed]_*)]:pl-4 dark:[&_blockquote:not([data-link-embed]_*)]:border-[color-mix(in_srgb,var(--base-800)_80%,var(--base-950))] [&_:is(ul,ol):not([data-link-embed]_*)]:space-y-1 [&_:is(ul,ol):not([data-link-embed]_*)]:pl-6 [&_ul:not([data-link-embed]_*)]:list-disc [&_ol:not([data-link-embed]_*)]:list-decimal [&_li:not([data-link-embed]_*)]:space-y-3 [&_:not(pre)>code:not([data-link-embed]_*)]:rounded [&_:not(pre)>code:not([data-link-embed]_*)]:bg-[color-mix(in_srgb,var(--base-100)_75%,var(--base-200))] [&_:not(pre)>code:not([data-link-embed]_*)]:px-1 [&_:not(pre)>code:not([data-link-embed]_*)]:py-0.5 [&_:not(pre)>code:not([data-link-embed]_*)]:font-mono [&_:not(pre)>code:not([data-link-embed]_*)]:text-[0.875em] dark:[&_:not(pre)>code:not([data-link-embed]_*)]:bg-base-950 [&_pre:not([data-link-embed]_*)]:overflow-x-auto [&_pre:not([data-link-embed]_*)]:rounded-md [&_pre:not([data-link-embed]_*)]:bg-[color-mix(in_srgb,var(--base-100)_75%,var(--base-200))] [&_pre:not([data-link-embed]_*)]:p-3 [&_pre:not([data-link-embed]_*)]:font-mono [&_pre:not([data-link-embed]_*)]:text-[0.875em] dark:[&_pre:not([data-link-embed]_*)]:bg-base-950 [&_hr:not([data-link-embed]_*)]:border-base-300 dark:[&_hr:not([data-link-embed]_*)]:border-[color-mix(in_srgb,var(--base-800)_80%,var(--base-950))] [&_a:not([data-link-embed]_*)]:text-accent-700 [&_a:not([data-link-embed]_*)]:underline [&_a:not([data-link-embed]_*)]:decoration-accent-700/40 [&_a:not([data-link-embed]_*)]:underline-offset-2 dark:[&_a:not([data-link-embed]_*)]:text-accent-300 dark:[&_a:not([data-link-embed]_*)]:decoration-accent-300/40 [&_a[data-link-target]:not([href])]:text-inherit! [&_a[data-link-target]:not([href])]:decoration-dotted dark:[&_a[data-link-target]:not([href])]:text-inherit! [&[contenteditable=true]_[data-image]]:cursor-pointer [&_[data-image]]:whitespace-normal [&_[data-image]>img]:mx-auto [&_[data-image]>img]:max-w-full [&_[data-image]>img]:rounded-md [&_[data-image]>figcaption]:mt-2 [&_[data-image]>figcaption]:text-center [&_[data-image]>figcaption]:text-sm [&_[data-image]>figcaption]:text-base-600 dark:[&_[data-image]>figcaption]:text-base-400 [&_.tableWrapper]:overflow-x-auto [&_table]:border-collapse [&_table]:text-left [&_table]:whitespace-normal [&_:is(th,td)]:border [&_:is(th,td)]:border-base-300 [&_:is(th,td)]:px-3 [&_:is(th,td)]:py-1.5 [&_:is(th,td)]:align-top [&_:is(th,td)]:min-w-16 dark:[&_:is(th,td)]:border-[color-mix(in_srgb,var(--base-800)_80%,var(--base-950))] [&_th]:font-semibold [&_.selectedCell]:bg-accent-500/10';
	// Task lists, math and footnotes of article Markdown.
	const articleClass =
		"[&_li[data-task]]:relative [&_li[data-task]]:list-none [&_li[data-task]]:before:absolute [&_li[data-task]]:before:-left-5 [&_li[data-task=false]]:before:content-['☐'] [&_li[data-task=true]]:before:content-['☑'] [&_ul[data-type=taskList]]:list-none! [&_ul[data-type=taskList]]:pl-0! [&_ul[data-type=taskList]>li]:flex [&_ul[data-type=taskList]>li]:gap-2 [&_ul[data-type=taskList]>li>label]:my-0! [&_ul[data-type=taskList]>li>div]:min-w-0 [&_ul[data-type=taskList]>li>div]:flex-1 [&_ul[data-type=taskList]>li>div]:space-y-3 [&_ul[data-type=taskList]_input]:accent-accent-600 [&_[data-math]]:font-mono [&_[data-math]]:text-[0.875em] [&_[data-math]]:text-accent-700 [&_[data-math]]:before:content-['$'] [&_[data-math]]:after:content-['$'] [&_[data-math]]:before:opacity-50 [&_[data-math]]:after:opacity-50 dark:[&_[data-math]]:text-accent-300 [&_[data-footnote-ref]]:text-accent-700 dark:[&_[data-footnote-ref]]:text-accent-300 [&_[data-footnote]]:relative [&_[data-footnote]]:space-y-3 [&_[data-footnote]]:pl-10 [&_[data-footnote]]:text-[0.9em] [&_[data-footnote]]:before:absolute [&_[data-footnote]]:before:left-0 [&_[data-footnote]]:before:text-base-500 [&_[data-footnote]]:before:content-['['_attr(data-footnote)_']'] [&_pre:is([data-html],[data-front-matter])]:whitespace-pre-wrap [&_pre:is([data-html],[data-front-matter])]:text-base-600 dark:[&_pre:is([data-html],[data-front-matter])]:text-base-400 [&_code[data-html]]:text-base-600 dark:[&_code[data-html]]:text-base-400 [&[contenteditable=true]_[data-html]]:cursor-pointer [&[contenteditable=true]_[data-front-matter]]:cursor-pointer";

	// An empty line says how to get the menu, while it is the one being written.
	const hintClass =
		'[&.ProseMirror-focused>p.is-empty:not(.is-editor-empty)]:before:pointer-events-none [&.ProseMirror-focused>p.is-empty:not(.is-editor-empty)]:before:float-left [&.ProseMirror-focused>p.is-empty:not(.is-editor-empty)]:before:h-0 [&.ProseMirror-focused>p.is-empty:not(.is-editor-empty)]:before:text-base-400 [&.ProseMirror-focused>p.is-empty:not(.is-editor-empty)]:before:content-[attr(data-placeholder)] dark:[&.ProseMirror-focused>p.is-empty:not(.is-editor-empty)]:before:text-base-600';

	onMount(() => {
		let instance: Editor | undefined;
		let destroyed = false;
		const create = () => {
			if (destroyed) return;
			const created = new Editor({
				element,
				extensions: [
					...(markdownTools
						? [
								...markdownTools.markdownExtensions(article, targets, code),
								...(article ? [ImageNode.configure({ src: imageSrc, edit: editImage })] : []),
								...(keep.keepHtml
									? [
											HtmlBlockNode.configure({ edit: editSource }),
											HtmlInlineNode.configure({ edit: editSource })
										]
									: []),
								...(keep.keepFrontMatter ? [FrontMatterNode.configure({ edit: editSource })] : [])
							]
						: ([Document, Paragraph, Text, HardBreak, History] as AnyExtension[])),
					Placeholder.configure({
						placeholder: menuTools
							? ({ editor: current, node }) =>
									current.isEmpty
										? placeholder
										: node.type.name === 'paragraph'
											? 'Type / for commands'
											: ''
							: placeholder
					}),
					...(menuTools ? [menuTools.slashMenu({ layer: host!, context: commandContext })] : []),
					DetectedTokens.configure({ class: linkClass }),
					...(embeds && !singleLine
						? [
								LinkEmbedNode.configure({
									isEmbed,
									embedOptions: () => ({
										embeds: embedList,
										clickToLoad: embedContext().clickToLoad,
										socialClient
									})
								})
							]
						: []),
					// Stored mentions are always shown; suggestions need a search.
					Mention.configure({
						HTMLAttributes: { class: linkClass },
						suggestion: searchActors
							? mentionSuggestions(searchActors, () => host!)
							: { allow: () => false }
					})
				],
				content: open(
					untrack(() => value),
					untrack(() => facets)
				),
				editable: !untrack(() => disabled || refused),
				editorProps: {
					// The line being written stays clear of the toolbar along the bottom of a touch screen.
					...(menuTools
						? {
								scrollMargin: { top: 8, right: 8, bottom: 72, left: 8 },
								scrollThreshold: { top: 0, right: 0, bottom: 64, left: 0 }
							}
						: {}),
					attributes: {
						id,
						role: searchActors ? 'combobox' : 'textbox',
						'aria-label': label,
						...(searchActors
							? {
									'aria-autocomplete': 'list',
									'aria-expanded': 'false',
									'aria-haspopup': 'listbox'
								}
							: { 'aria-multiline': String(!singleLine) }),
						class: cn(
							editorClass,
							markdownTools ? markdownClass : 'whitespace-pre-wrap [&_[data-link-embed]]:my-3',
							article && articleClass,
							menuTools && hintClass
						)
					},
					handleKeyDown: (view, event) =>
						singleLine &&
						event.key === 'Enter' &&
						!event.isComposing &&
						!view.dom.getAttribute('aria-activedescendant'),
					transformPastedText: (text) => (singleLine ? text.replace(/[\r\n]+/g, ' ') : text),
					// A copied selection is the Markdown it stands for, which a paste reads back.
					clipboardTextSerializer: (slice, view) => {
						const { from, to } = view.state.selection;
						const plain = slice.content.textBetween(0, slice.content.size, '\n\n');
						const start = view.state.doc.resolve(from);
						if (
							!markdownTools ||
							(start.parent.type.spec.code && start.sameParent(view.state.doc.resolve(to)))
						)
							return plain;
						// Part of one block (a list item, a table cell, a quote) is its text, not a new
						// list, table or quote: when the slice holds a single path down to one textblock,
						// open on both sides, only that block's content is written.
						let content = slice.content;
						let node = content.childCount === 1 ? content.firstChild : null;
						let depth = 0;
						while (node && !node.isTextblock && node.childCount === 1) {
							node = node.firstChild;
							depth++;
						}
						if (node?.isTextblock && slice.openStart > depth && slice.openEnd > depth)
							content = node.content;
						const nodes = content.toJSON() ?? [];
						// Part of one line is inline content; it is written as a paragraph.
						const inline = content.firstChild?.isInline;
						const document = editorToDocument(
							{ type: 'doc', content: inline ? [{ type: 'paragraph', content: nodes }] : nodes },
							targets
						);
						return markdownTools.richTextToMarkdown(document, { article }) || plain;
					},
					// Accept text only, read as Markdown where the editor supports it.
					handlePaste: (_view, event) => {
						const files = imageFiles(event.clipboardData);
						if (files.length) {
							event.preventDefault();
							void insertImages(files);
							return true;
						}
						const text = event.clipboardData?.getData('text/plain');
						if (text === undefined) return false;
						event.preventDefault();
						paste(created, text);
						return true;
					},
					handleDOMEvents: {
						drop: (view, event) => {
							const files = imageFiles(event.dataTransfer);
							if (!files.length) return false;
							event.preventDefault();
							const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
							void insertImages(files, at?.pos);
							return true;
						}
					}
				},
				onUpdate: ({ editor: updated }) => changed(updated),
				onBlur: () => flush()
			});
			instance = created;
			editor = created;
		};
		if (markdown)
			void Promise.all([
				import('../editor/markdown.js'),
				withMenus ? import('../editor/article-menus.js') : undefined
			]).then(([module, menuModule]) => {
				markdownTools = module;
				menuTools = menuModule;
				create();
			});
		else create();
		// Leaving or hiding the page and save shortcuts are heard where they run first.
		const stopLeave = defer ? flushOnLeave(flush) : undefined;
		return () => {
			flush();
			stopLeave?.();
			destroyed = true;
			instance?.destroy();
			editor = null;
		};
	});
	$effect(() => {
		const facetsKey = JSON.stringify(facets ?? null);
		if (editor && (value !== current || facetsKey !== currentFacets)) {
			// New facets for the same text: an edit not written yet is written first, and kept.
			if (value === current && pending) {
				flush();
				currentFacets = facetsKey;
				return;
			}
			// The app's text replaces an edit not written yet.
			clearTimeout(timer);
			pending = undefined;
			since = 0;
			if (value !== current) slow = initialSlow(value);
			current = value;
			currentFacets = facetsKey;
			imageOpen = false;
			sourceOpen = false;
			editor.commands.setContent(open(value, facets), { emitUpdate: false });
		}
	});
	$effect(() => {
		const locked = disabled || refused;
		editor?.setEditable(!locked, false);
		editor?.view.dom.setAttribute('aria-disabled', String(locked));
		if (locked) imageOpen = false;
		if (locked) sourceOpen = false;
	});
</script>

<!-- Pointer-only: the editor inside is what keyboards reach. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={host}
	class={cn(
		'relative min-w-0 rounded-sm focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-accent-700 dark:focus-within:outline-accent-300',
		className
	)}
	data-slot="rich-text-editor"
	onmousedown={(event) => {
		// Room the class gives beyond the text still places the cursor, at the end.
		if (event.button !== 0 || (event.target !== host && event.target !== element)) return;
		if (!editor?.isEditable) return;
		event.preventDefault();
		editor.commands.focus('end');
	}}
>
	<div bind:this={element}></div>
	{#if ImageDialog && image}
		<ImageDialog
			bind:open={imageOpen}
			src={imageSrc(image.url)}
			alt={image.alt}
			caption={image.title}
			onCloseAutoFocus={(event) => {
				if (editor && !editor.isDestroyed && editor.isEditable) {
					event.preventDefault();
					editor.commands.focus();
				}
			}}
			onsave={({ alt, caption }) =>
				withImage((position, attrs) =>
					editor?.view.dispatch(
						editor.state.tr.setNodeMarkup(position, undefined, { ...attrs, alt, title: caption })
					)
				)}
			onremove={() =>
				withImage((position, _attrs, size) =>
					editor
						?.chain()
						.deleteRange({ from: position, to: position + size })
						.run()
				)}
		/>
	{/if}
	{#if SourceDialog && source}
		<SourceDialog
			bind:open={sourceOpen}
			title={SOURCE_TITLES[source.type]}
			value={source.value}
			inline={source.type === HTML_INLINE}
			onCloseAutoFocus={(event) => {
				if (editor && !editor.isDestroyed && editor.isEditable) {
					event.preventDefault();
					editor.commands.focus();
				}
			}}
			onsave={(value) =>
				withSource((position, attrs) =>
					editor?.view.dispatch(
						editor.state.tr.setNodeMarkup(position, undefined, { ...attrs, value })
					)
				)}
			onremove={() =>
				withSource((position, _attrs, size) =>
					editor
						?.chain()
						.deleteRange({ from: position, to: position + size })
						.run()
				)}
		/>
	{/if}
	{#if menuTools && editor && host}
		<menuTools.EditorMenus {editor} context={commandContext} />
		{#if images?.upload}
			<input
				bind:this={picker}
				type="file"
				accept="image/*"
				multiple
				hidden
				onchange={() => {
					if (picker?.files?.length) void insertImages(Array.from(picker.files));
					if (picker) picker.value = '';
				}}
			/>
		{/if}
	{/if}
</div>
