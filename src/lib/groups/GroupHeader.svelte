<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { GroupSummary } from '../groups-data.js';
	import { cn } from '../utils.js';
	import GroupAvatar from './GroupAvatar.svelte';

	// The top of a group's page: picture, name, handle, description, and whatever the app puts
	// beside them (a join button) and under them (member faces, a count).
	let {
		group,
		actions,
		children,
		class: className
	}: {
		group: Pick<GroupSummary, 'name' | 'handle' | 'description' | 'avatar'>;
		/** Beside the picture, e.g. `GroupJoinButton`. */
		actions?: Snippet;
		/** Under the description. */
		children?: Snippet;
		class?: string;
	} = $props();
</script>

<header class={cn('min-w-0', className)}>
	<div class="flex items-start justify-between gap-3">
		<GroupAvatar name={group.name} src={group.avatar} size={72} />
		{#if actions}<div class="shrink-0">{@render actions()}</div>{/if}
	</div>
	<h1 class="mt-3 text-2xl leading-tight font-semibold tracking-tight text-balance">
		{group.name}
	</h1>
	<p class="mt-0.5 truncate text-sm text-base-600 dark:text-base-400">@{group.handle}</p>
	{#if group.description}
		<p class="mt-2 text-[15px] leading-snug whitespace-pre-line">{group.description}</p>
	{/if}
	{@render children?.()}
</header>
