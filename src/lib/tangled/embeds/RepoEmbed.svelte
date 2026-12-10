<script lang="ts">
	import type { LinkEmbedProps } from '../../embeds/types.js';
	import type { TangledLinkEmbedRef } from '../link-embeds.js';
	import TangledRepoCard from '../TangledRepoCard.svelte';
	import type { TangledRepo } from '../types.js';
	import Loaded from './Loaded.svelte';

	let props: LinkEmbedProps<TangledLinkEmbedRef<'repo'>, TangledRepo> = $props();
</script>

<Loaded embed={props}>
	{#snippet children(repo)}
		<TangledRepoCard
			{repo}
			compact={props.compact}
			write={props.ref.options.write}
			viewer={props.ref.options.viewer}
			fetch={props.ref.options.fetch}
			class="max-w-lg"
		/>
	{/snippet}
</Loaded>
