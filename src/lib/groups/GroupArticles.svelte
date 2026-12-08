<script lang="ts" generics="T extends GroupArticle">
	import { X } from '@sketchyicons/svelte';
	import ArticleCard from '../articles/ArticleCard.svelte';
	import Icon from '../components/Icon.svelte';
	import IconButton from '../components/IconButton.svelte';
	import type { GroupArticle } from '../groups-data.js';

	// Articles in a group, as `ArticleCard` rows with their author.
	let {
		articles,
		href,
		cover,
		external = false,
		empty = 'No articles yet',
		removable,
		onremove
	}: {
		articles: readonly T[];
		href: (article: T) => string;
		/** Address of an article's cover. */
		cover?: (article: T) => string | undefined;
		/** Articles are read on another site. */
		external?: boolean;
		empty?: string;
		/** Which articles the viewer may take off the list. */
		removable?: (article: T) => boolean;
		onremove?: (article: T) => void;
	} = $props();
</script>

{#if articles.length}
	<ul class="grid gap-8">
		{#each articles as article (article.uri)}
			<li class="flex items-start gap-2">
				<ArticleCard
					{article}
					href={href(article)}
					cover={cover?.(article)}
					{external}
					layout="row"
					class="min-w-0 flex-1"
					byline={article.author.name || article.author.handle ? author : undefined}
				/>
				{#snippet author()}<span>{article.author.name || article.author.handle}</span>{/snippet}
				{#if onremove && (removable?.(article) ?? true)}
					<IconButton
						label="Remove “{article.title}” from this group"
						size="sm"
						class="shrink-0"
						onclick={() => onremove(article)}><Icon img={X} size={16} /></IconButton
					>
				{/if}
			</li>
		{/each}
	</ul>
{:else}
	<p class="py-10 text-center text-sm text-base-600 dark:text-base-400">{empty}</p>
{/if}
