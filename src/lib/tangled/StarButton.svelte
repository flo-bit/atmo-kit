<script lang="ts">
	import { Star } from '@sketchyicons/svelte';
	import { untrack } from 'svelte';
	import Button from '../components/Button.svelte';
	import Icon from '../components/Icon.svelte';
	import { cn } from '../utils.js';
	import { formatCount } from './format.js';
	import { lookUpStar, starsFor, starState, toggleStar } from './stars.svelte.js';
	import type { RecordWriter } from './types.js';

	let {
		repo,
		count,
		write,
		viewer,
		fetch: read,
		class: className
	}: {
		/** The repository's DID. */
		repo: string;
		count?: number;
		write: RecordWriter;
		/** The signed-in account's DID. */
		viewer: string;
		fetch?: typeof fetch;
		class?: string;
	} = $props();

	const id = $props.id();
	// Read the reactive map outside the derivation that first creates it.
	let stars = $derived(starsFor(write));
	let star = $derived(starState(stars, viewer, repo));
	$effect(() => {
		const [writer, account, subject, fetch] = [write, viewer, repo, read];
		untrack(() => lookUpStar(writer, account, subject, fetch));
	});
	let starred = $derived(typeof star.uri === 'string');
	let shown = $derived(Math.max(0, (count ?? 0) + star.added));
	let message = $derived(
		star.failed === 'star'
			? 'Could not star. Try again.'
			: star.failed === 'unstar'
				? 'Could not take the star back. Try again.'
				: ''
	);
</script>

<Button
	variant="secondary"
	size="sm"
	class={cn('min-h-7.5 gap-1 px-2', className)}
	disabled={star.busy && star.uri === undefined}
	aria-busy={star.busy}
	aria-label="Star"
	aria-pressed={starred}
	aria-describedby={shown ? `${id}-count` : undefined}
	title={message || undefined}
	onclick={() => toggleStar(write, viewer, repo, read)}
>
	<Icon img={Star} size={14} class={starred ? 'text-accent-700 dark:text-accent-300' : ''} />
	{starred ? 'Starred' : 'Star'}
	{#if shown}<span id="{id}-count" class="text-base-600 tabular-nums dark:text-base-400"
			>{formatCount(shown)}<span class="sr-only"> {shown === 1 ? 'star' : 'stars'}</span></span
		>{/if}
</Button>
<span role="status" class="sr-only">{message}</span>
