<script lang="ts" module>
	export type PosterPlaceholderProps = { title: string; year?: string | null; class?: string };
</script>

<script lang="ts">
	import { cn } from '../utils.js';

	let { title, year = null, class: className }: PosterPlaceholderProps = $props();
</script>

<span
	class={cn(
		'flex size-full flex-col items-center justify-center gap-0.5 overflow-hidden bg-base-100 p-2 text-center text-xs text-base-700 dark:bg-base-900 dark:text-base-300',
		className
	)}
>
	<span class="line-clamp-4 break-words">{title || 'Untitled'}</span>
	{#if year}
		<span class="text-base-600 dark:text-base-400">{year}</span>
	{/if}
</span>
