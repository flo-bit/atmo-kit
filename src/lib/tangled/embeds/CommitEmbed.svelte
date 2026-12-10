<script lang="ts">
	import type { LinkEmbedProps } from '../../embeds/types.js';
	import type { TangledLinkEmbedRef } from '../link-embeds.js';
	import TangledCommitCard from '../TangledCommitCard.svelte';
	import type { TangledCommit } from '../types.js';
	import Loaded from './Loaded.svelte';

	let props: LinkEmbedProps<TangledLinkEmbedRef<'commit'>, TangledCommit> = $props();
</script>

<Loaded embed={props}>
	{#snippet children(commit)}<TangledCommitCard {commit} class="max-w-lg" />{/snippet}
</Loaded>
