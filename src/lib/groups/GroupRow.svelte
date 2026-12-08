<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Lock } from '@sketchyicons/svelte';
	import Icon from '../components/Icon.svelte';
	import type { GroupSummary } from '../groups-data.js';
	import { hoverRecess, focus } from '../styles.js';
	import { cn } from '../utils.js';
	import GroupAvatar from './GroupAvatar.svelte';

	// A group in a list: picture, name, a line under it, and an optional action on the right.
	// The whole row links to the group; the action stays clickable on its own.
	let {
		group,
		href,
		detail,
		locked = false,
		description = false,
		action,
		class: className
	}: {
		group: Pick<GroupSummary, 'name' | 'handle' | 'description' | 'avatar'>;
		href: string;
		/** The line under the name. Defaults to the handle. */
		detail?: string;
		/** Marks a group whose content only members read. */
		locked?: boolean;
		/** Show two lines of the description. */
		description?: boolean;
		/** On the right, e.g. `GroupJoinButton`. */
		action?: Snippet;
		class?: string;
	} = $props();
</script>

<div class={cn('relative flex items-center gap-3 px-4 py-3', hoverRecess, className)}>
	<GroupAvatar name={group.name} src={group.avatar} />
	<span class="min-w-0 flex-1">
		<a
			{href}
			class={cn(
				'flex items-center gap-1.5 rounded-sm text-[15px] leading-snug font-semibold after:absolute after:inset-0',
				focus
			)}
		>
			<span class="truncate">{group.name}</span>
			{#if locked}
				<Icon img={Lock} size={13} class="shrink-0 text-base-500" label="Members only" />
			{/if}
		</a>
		<span class="block truncate text-sm text-base-600 dark:text-base-400"
			>{detail ?? `@${group.handle}`}</span
		>
		{#if description && group.description}
			<span class="mt-1 line-clamp-2 text-sm leading-snug">{group.description}</span>
		{/if}
	</span>
	{#if action}<span class="relative z-1 shrink-0">{@render action()}</span>{/if}
</div>
