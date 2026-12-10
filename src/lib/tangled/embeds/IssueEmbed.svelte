<script lang="ts">
	import type { LinkEmbedProps } from '../../embeds/types.js';
	import type { TangledLinkEmbedRef } from '../link-embeds.js';
	import TangledIssueCard from '../TangledIssueCard.svelte';
	import type { TangledIssue } from '../types.js';
	import { loaded } from './loaded.svelte.js';

	let props: LinkEmbedProps<TangledLinkEmbedRef<'issue' | 'pull'>, TangledIssue> = $props();
	const issue = loaded(() => props);
</script>

{#if issue.value}
	<TangledIssueCard issue={issue.value} class="max-w-lg" />
{:else}{@render props.fallback()}{/if}
