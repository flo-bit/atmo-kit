<script lang="ts">
	import Subheading from '../components/Subheading.svelte';
	import { safeHttpUrl } from '../urls.js';
	import { groupJoinPolicyText, type GroupRule, type GroupSummary } from '../groups-data.js';
	import { action, focus } from '../styles.js';

	// What a group says about itself: how to join, its website, and its rules. Rules live in
	// the members space, so only members see them; pass none for everyone else.
	let {
		group,
		rules = [],
		facts = []
	}: {
		group: Pick<GroupSummary, 'joinPolicy' | 'website'>;
		rules?: readonly GroupRule[];
		/** More lines the app knows, e.g. whether outsiders can read the group's posts. */
		facts?: readonly string[];
	} = $props();
	let website = $derived(safeHttpUrl(group.website));
	let lines = $derived([
		...(group.joinPolicy ? [groupJoinPolicyText(group.joinPolicy)] : []),
		...facts
	]);
</script>

<div class="grid gap-6">
	{#if lines.length || website}
		<ul class="grid gap-1 text-[15px]">
			{#each lines as line (line)}<li>{line}</li>{/each}
			{#if website}
				<li>
					<a
						href={website}
						target="_blank"
						rel="noopener noreferrer"
						class="rounded-sm hover:underline {action} {focus}"
						>{website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a
					>
				</li>
			{/if}
		</ul>
	{/if}
	{#if rules.length}
		<section>
			<Subheading class="pb-2">Rules</Subheading>
			<ol class="grid list-decimal gap-2 pl-5 text-[15px] leading-snug">
				{#each rules as rule (rule.title)}
					<li>
						<span class="font-medium">{rule.title}</span>
						{#if rule.text}<span class="block text-base-600 dark:text-base-400">{rule.text}</span
							>{/if}
					</li>
				{/each}
			</ol>
		</section>
	{/if}
</div>
