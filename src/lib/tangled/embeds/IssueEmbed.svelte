<script lang="ts">
	import type { LinkEmbedProps } from '../../embeds/types.js';
	import type { TangledLinkEmbedRef } from '../link-embeds.js';
	import TangledIssueCard from '../TangledIssueCard.svelte';
	import type { TangledIssue } from '../types.js';
	import Loaded from './Loaded.svelte';

	let props: LinkEmbedProps<TangledLinkEmbedRef<'issue' | 'pull'>, TangledIssue> = $props();
</script>

<Loaded embed={props}>
	{#snippet children(issue)}<TangledIssueCard {issue} class="max-w-lg" />{/snippet}
</Loaded>
