<script lang="ts" generics="T extends GroupArticle">
	import ArticleCard from '../articles/ArticleCard.svelte';
	import type { GroupArticle } from '../groups-data.js';

	// Articles in a group, as `ArticleCard` rows with their author.
	let {
		articles,
		href,
		cover,
		external = false,
		empty = 'No articles yet'
	}: {
		articles: readonly T[];
		href: (article: T) => string;
		/** Address of an article's cover. */
		cover?: (article: T) => string | undefined;
		/** Articles are read on another site. */
		external?: boolean;
		empty?: string;
	} = $props();
</script>

{#if articles.length}
	<ul class="grid gap-8">
		{#each articles as article (article.uri)}
			<li>
				<ArticleCard
					{article}
					href={href(article)}
					cover={cover?.(article)}
					{external}
					layout="row"
				>
					{#snippet byline()}<span>{article.author.name || article.author.handle}</span>{/snippet}
				</ArticleCard>
			</li>
		{/each}
	</ul>
{:else}
	<p class="py-10 text-center text-sm text-base-600 dark:text-base-400">{empty}</p>
{/if}
