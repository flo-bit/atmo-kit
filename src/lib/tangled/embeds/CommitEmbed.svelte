<script lang="ts">
	import type { LinkEmbedProps } from '../../embeds/types.js';
	import type { TangledLinkEmbedRef } from '../link-embeds.js';
	import TangledCommitCard from '../TangledCommitCard.svelte';
	import type { TangledCommit } from '../types.js';
	import { loaded } from './loaded.svelte.js';

	let props: LinkEmbedProps<TangledLinkEmbedRef<'commit'>, TangledCommit> = $props();
	const commit = loaded(() => props);
</script>

{#if commit.value}
	<TangledCommitCard commit={commit.value} class="max-w-lg" />
{:else}{@render props.fallback()}{/if}
