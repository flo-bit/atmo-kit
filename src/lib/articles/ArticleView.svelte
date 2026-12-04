<script lang="ts">
	import type { Snippet } from 'svelte';
	import Avatar from '../components/Avatar.svelte';
	import RichText from '../components/RichText.svelte';
	import type { LinkEmbed } from '../embeds/types.js';
	import type { RichTextDocument } from '../richtext/document.js';
	import { safeLinkHref } from '../urls.js';
	import { cn } from '../utils.js';
	import ArticleCodeBlock from './ArticleCodeBlock.svelte';
	import { formatArticleDate } from './dates.js';
	import { articleCodeKey, articleMathKey } from './markdown.js';
	import { sizedImage, type SizedImage } from '../media.js';
	import type { ArticleSummary } from './records.js';
	import { articleClass } from './styles.js';
	import type { LinkTargets } from '../richtext/link-targets.js';

	// An article as it is read: cover, title, byline and the text.
	let {
		article,
		content,
		subtitle,
		cover,
		author,
		imageSrc,
		code = {},
		math: formulas = {},
		embeds = true,
		embedData,
		linkTargets,
		html,
		header,
		byline,
		actions,
		children,
		class: className
	}: {
		article: Pick<ArticleSummary, 'title' | 'publishedAt'>;
		/** The text, parsed with `parseArticleText`. */
		content?: RichTextDocument;
		/** Shown under the title: a description the author wrote. */
		subtitle?: string;
		/**
		 * The cover image: its address, or a `SizedImage` with its size (space is kept while it
		 * loads), a `srcset` and its priority.
		 */
		cover?: string | SizedImage;
		author?: { name: string; avatar?: string; href?: string };
		/** The address to load an uploaded image (`cid:` destination) from, or a `SizedImage`. */
		imageSrc?: (url: string) => string | SizedImage | undefined;
		/**
		 * Highlighted markup of code blocks by `articleCodeKey`, inserted as is: only pass a
		 * highlighter's output. Blocks without an entry are shown plain.
		 */
		code?: Record<string, string>;
		/**
		 * Rendered formulas by `articleMathKey`, inserted as is: only pass a renderer's output,
		 * such as KaTeX's. Formulas without an entry are shown as their source.
		 */
		math?: Record<string, string>;
		/** Bare links on their own line as embeds: the app's, a list, or none. */
		embeds?: boolean | readonly LinkEmbed[];
		/** What `loadLinkEmbedData` loaded for the embeds, so that they are shown with the text. */
		embedData?: Record<string, unknown>;
		/** Links that are not HTTP(S) the text keeps, as given to `parseArticleText`. */
		linkTargets?: LinkTargets;
		/**
		 * Renders raw HTML kept by the parser (`keepHtml`); see `RichText`. Without it, HTML is
		 * shown as its source. Kit does not sanitize `value`.
		 */
		html?: Snippet<[value: string, options: { block: boolean }]>;
		/** Above the title, e.g. a link to the publication. */
		header?: Snippet;
		/** In place of the author, e.g. the publication. */
		byline?: Snippet;
		/** At the end of the byline, e.g. Edit and Delete for the author. */
		actions?: Snippet;
		/** The text when it is not Markdown: shown when there is no `content`, and styled by the app. */
		children?: Snippet;
		class?: string;
	} = $props();

	let authorHref = $derived(safeLinkHref(author?.href));
	// A plain address is shown as before; a `SizedImage` is checked like the text's images.
	let coverImage = $derived<SizedImage | undefined>(
		typeof cover === 'string' ? (cover ? { src: cover } : undefined) : sizedImage(cover)
	);
</script>

<article class={cn('w-full', className)}>
	{#if coverImage}<img
			src={coverImage.src}
			srcset={coverImage.srcset}
			sizes={coverImage.sizes}
			width={coverImage.width}
			height={coverImage.height}
			alt=""
			loading={coverImage.loading}
			fetchpriority={coverImage.fetchpriority}
			class="mb-8 h-auto max-h-[90dvh] w-full rounded-xl object-cover"
		/>{/if}
	{#if header}{@render header()}{/if}
	<h1
		class={[
			'text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl',
			header && 'mt-5'
		]}
	>
		{article.title}
	</h1>
	{#if subtitle}
		<p class="mt-4 text-xl text-pretty text-base-600 dark:text-base-400">{subtitle}</p>
	{/if}
	<div class="mt-6 flex flex-wrap items-center gap-3 text-sm">
		{#if byline}
			{@render byline()}
		{:else if author}
			<Avatar name={author.name} src={author.avatar} size={32} />
			{#if authorHref}
				<a href={authorHref} class="rounded-sm font-medium hover:underline">{author.name}</a>
			{:else}
				<span class="font-medium">{author.name}</span>
			{/if}
		{/if}
		<time datetime={article.publishedAt} class="whitespace-nowrap text-base-500"
			>{formatArticleDate(article.publishedAt)}</time
		>
		{#if actions}<span class="ml-auto flex items-center gap-1">{@render actions()}</span>{/if}
	</div>

	<!-- `content` first: markup between the tags is a `children` snippet even when it is empty. -->
	{#if content}
		<RichText
			{content}
			{embeds}
			{embedData}
			{linkTargets}
			{imageSrc}
			{html}
			headingOffset={1}
			class="mt-10 {articleClass}"
		>
			{#snippet codeBlock(value, lang)}
				<ArticleCodeBlock {value} html={code[articleCodeKey(value, lang)]} />
			{/snippet}
			{#snippet math(value, display)}
				{@const markup = formulas[articleMathKey(value, display)]}
				<!-- eslint-disable-next-line svelte/no-at-html-tags -- app-rendered formula markup -->
				{#if markup}{@html markup}{:else}<code>{value}</code>{/if}
			{/snippet}
		</RichText>
	{:else if children}
		<div class="mt-10">{@render children()}</div>
	{/if}
</article>
