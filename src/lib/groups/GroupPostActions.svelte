<script lang="ts">
	import { Heart, MessageCircle, Trash2 } from '@sketchyicons/svelte';
	import Icon from '../components/Icon.svelte';
	import { focus } from '../styles.js';

	// The row under a post in a group: reply, like and, for one's own post, delete. Posts in a
	// group stay there, so these are buttons the app answers, not links to another app. Pass it
	// to `GroupPosts` as `actions`. Leave a callback out and its button is not shown (a like
	// count still is).
	let {
		likes = 0,
		liked = false,
		replies,
		busy = false,
		onreply,
		onlike,
		ondelete
	}: {
		likes?: number;
		/** The viewer liked it. */
		liked?: boolean;
		/** Shown beside the reply button when given. */
		replies?: number;
		/** A change is under way: the buttons wait. */
		busy?: boolean;
		onreply?: () => void;
		/** Like, or take the like back. */
		onlike?: () => void;
		ondelete?: () => void;
	} = $props();
	const button = `inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-ui tabular-nums transition-colors hover:text-accent-700 disabled:cursor-default disabled:opacity-60 dark:hover:text-accent-300 ${focus}`;
</script>

<div class="mt-1 flex items-center gap-5 text-xs text-base-600 dark:text-base-400">
	{#if onreply}
		<button type="button" class={button} disabled={busy} onclick={onreply}>
			<Icon img={MessageCircle} size={16} /><span
				>{#if replies}{replies}<span class="sr-only">
						{replies === 1 ? 'reply' : 'replies'},
					</span>{/if}<span class={replies ? 'sr-only' : ''}>Reply</span></span
			>
		</button>
	{/if}
	{#if onlike}
		<button
			type="button"
			class="{button} {liked ? 'text-accent-700 dark:text-accent-300' : ''}"
			aria-pressed={liked}
			aria-label="Like, {likes} {likes === 1 ? 'like' : 'likes'}"
			disabled={busy}
			onclick={onlike}
		>
			<Icon img={Heart} size={16} class={liked ? 'fill-current' : ''} /><span>{likes}</span>
		</button>
	{:else if likes}
		<span class="inline-flex min-h-8 items-center gap-1.5 tabular-nums">
			<Icon img={Heart} size={16} /><span
				>{likes}<span class="sr-only"> {likes === 1 ? 'like' : 'likes'}</span></span
			>
		</span>
	{/if}
	{#if ondelete}
		<button type="button" class="{button} ml-auto" disabled={busy} onclick={ondelete}>
			<Icon img={Trash2} size={16} /><span>Delete</span>
		</button>
	{/if}
</div>
