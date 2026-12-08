<script lang="ts" generics="T extends PostData & { replies?: T[] }">
	import type { Snippet } from 'svelte';
	import NestedComments from '../components/NestedComments.svelte';
	import type { PreferredSocialClient } from '../social/preferred-client.js';
	import type { PostData } from '../social/posts.js';

	// Posts in a group's posts space, newest first, as `NestedComments` shows them. By default
	// replies are left to the post's own page: each post links onward with its reply count.
	// A page that loaded the replies shows them with `depth`.
	let {
		posts,
		empty = 'No posts yet',
		depth = 1,
		socialClient,
		postUrl,
		profileUrl,
		actions
	}: {
		posts: readonly T[];
		empty?: string;
		/** Levels shown: 1 is the posts alone, 2 adds their replies, and so on. */
		depth?: number;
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
		maxDepth={depth}
		{socialClient}
		{postUrl}
		{profileUrl}
		{actions}
	/>
{:else}
	<p class="py-10 text-center text-sm text-base-600 dark:text-base-400">{empty}</p>
{/if}
