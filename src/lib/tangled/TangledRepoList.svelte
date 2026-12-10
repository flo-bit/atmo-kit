<script lang="ts" module>
	import type { RecordWriter, TangledRepo } from './types.js';

	export type TangledRepoListProps = {
		/** E.g. `getRepos(did)`, in the order to show. */
		repos: readonly TangledRepo[];
		/** Show each owner's picture and handle; off for one account's own repositories. */
		owner?: boolean;
		/** Where a card leads: the repository on Tangled unless given. */
		href?: (repo: TangledRepo) => string | undefined;
		/** With `viewer`, adds Star buttons; see `TangledRepoCard`. */
		write?: RecordWriter;
		/** The signed-in account's DID. */
		viewer?: string;
		fetch?: typeof fetch;
		class?: string;
	};
</script>

<script lang="ts">
	import { cn } from '../utils.js';
	import TangledRepoCard from './TangledRepoCard.svelte';

	let {
		repos,
		owner = false,
		href,
		write,
		viewer,
		fetch: read,
		class: className
	}: TangledRepoListProps = $props();
</script>

{#if repos.length}
	<div class={cn('@container min-w-0', className)}>
		<ul class="grid gap-3 @xl:grid-cols-2">
			{#each repos as repo, index (`${repo.did}:${index}`)}
				<li class="grid min-w-0">
					<TangledRepoCard {repo} {owner} href={href?.(repo)} {write} {viewer} fetch={read} />
				</li>
			{/each}
		</ul>
	</div>
{/if}
