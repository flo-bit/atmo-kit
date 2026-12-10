<script lang="ts">
	import { Checkbox, Label, LinkEmbed } from '#lib';
	import {
		TangledActivity,
		TangledCode,
		TangledCommitCard,
		TangledIssueCard,
		TangledRepoCard,
		TangledRepoList,
		tangledLinkEmbeds
	} from '#lib/tangled.js';
	import { demoWriter, examplesFetch, tangledExamples, viewer } from '../tangled/examples.js';
	import { mika } from './fixtures.js';
	let { name, compact = false }: { name: string; compact?: boolean } = $props();

	// Recorded answers only: the examples never contact Tangled or write anywhere.
	const examples = tangledExamples(mika);
	let fail = $state(false);
	const write = demoWriter(() => fail);
	const embeds = tangledLinkEmbeds({ fetch: examplesFetch });
</script>

{#await examples then example}
	<div class="w-full space-y-4">
		{#if name === 'TangledRepoCard'}
			<TangledRepoCard repo={example.core} {write} {viewer} fetch={examplesFetch} />
			{#if !compact}
				<TangledRepoCard repo={example.jacquard} {write} {viewer} fetch={examplesFetch} />
				<TangledRepoCard repo={example.chroma} compact />
				<Label><Checkbox bind:checked={fail} />Simulate a failed write</Label>
			{/if}
		{:else if name === 'TangledIssueCard'}
			<TangledIssueCard issue={example.merged} />
			{#if !compact}
				<TangledIssueCard issue={example.open} />
				<TangledIssueCard issue={example.closed} />
			{/if}
		{:else if name === 'TangledCommitCard'}
			<TangledCommitCard commit={example.commit} />
		{:else if name === 'TangledCode'}
			{#if compact}
				<TangledCode code={example.snippet.text} path={example.snippet.name} maxLines={8} />
			{:else}
				<LinkEmbed url={example.snippet.url} {embeds} />
				<LinkEmbed url={example.file.url} {embeds} />
			{/if}
		{:else if name === 'TangledRepoList'}
			<TangledRepoList repos={compact ? example.repos.slice(0, 2) : example.repos} />
		{:else if name === 'TangledActivity'}
			{#if compact}
				<TangledActivity months={example.activity.months.slice(0, 1)} repos={2} items={1} />
			{:else}
				<TangledActivity months={example.activity.months} />
			{/if}
		{/if}
	</div>
{/await}
