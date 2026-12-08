<script lang="ts" generics="T extends PostData & { replies?: T[] }">
	import type { Snippet } from 'svelte';
	import NestedComments from '../components/NestedComments.svelte';
	import type { PreferredSocialClient } from '../social/preferred-client.js';
	import type { PostData } from '../social/posts.js';

	// Posts in a group's posts space, newest first, as `NestedComments` shows them. Replies are
	// left to the post's own page: each post links onward with its reply count.
	let {
		posts,
		empty = 'No posts yet',
		socialClient,
		postUrl,
		profileUrl,
		actions
	}: {
		posts: readonly T[];
		empty?: string;
		socialClient?: PreferredSocialClient | null;
		postUrl?: (post: T) => string | null | undefined;
		profileUrl?: (post: T) => string | null | undefined;
		/** Replaces the outbound reply, repost and like links. */
		actions?: Snippet<[T]>;
	} = $props();
</script>

{#if posts.length}
	<NestedComments
		comments={posts as T[]}
		maxDepth={1}
		{socialClient}
		{postUrl}
		{profileUrl}
		{actions}
	/>
{:else}
	<p class="py-10 text-center text-sm text-base-600 dark:text-base-400">{empty}</p>
{/if}
