<script lang="ts">
	import { ArrowUpRight } from '@sketchyicons/svelte';
	import Icon from '../../components/Icon.svelte';
	import { focus, muted } from '../../styles.js';
	import { cn } from '../../utils.js';

	// The line under a code excerpt that opens it on Tangled.
	let { href, text }: { href: string; text: string } = $props();
</script>

<a
	{href}
	target="_blank"
	rel="noopener noreferrer"
	class={cn(
		'flex w-fit max-w-full items-center gap-1 rounded text-xs hover:text-accent-700 dark:hover:text-accent-300',
		muted,
		focus
	)}
>
	<span class="min-w-0 truncate">{text}</span>
	<Icon img={ArrowUpRight} size={13} class="shrink-0" />
</a>
