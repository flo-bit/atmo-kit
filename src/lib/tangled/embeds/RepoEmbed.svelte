<script lang="ts">
	import type { LinkEmbedProps } from '../../embeds/types.js';
	import type { TangledLinkEmbedRef } from '../link-embeds.js';
	import TangledRepoCard from '../TangledRepoCard.svelte';
	import type { TangledRepo } from '../types.js';
	import { loaded } from './loaded.svelte.js';

	let props: LinkEmbedProps<TangledLinkEmbedRef<'repo'>, TangledRepo> = $props();
	const repo = loaded(() => props);
</script>

{#if repo.value}
	<TangledRepoCard
		repo={repo.value}
		compact={props.compact}
		write={props.ref.options.write}
		viewer={props.ref.options.viewer}
		fetch={props.ref.options.fetch}
		class="max-w-lg"
	/>
{:else}{@render props.fallback()}{/if}
