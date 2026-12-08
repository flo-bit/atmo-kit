<script lang="ts">
	import type { Snippet } from 'svelte';
	import Tabs from '../components/Tabs.svelte';
	import {
		groupTabLabels,
		groupTabs,
		type GroupContentTab,
		type GroupTab
	} from '../groups-data.js';

	// A group's sections: the content tabs the group turned on, then About and Members. The app
	// renders each panel and decides whether the chosen tab goes into the address.
	let {
		tabs,
		value = $bindable(),
		labels = {},
		class: className,
		children
	}: {
		/** The content tabs the group turned on. */
		tabs: readonly GroupContentTab[];
		value?: GroupTab;
		/** Override a label, e.g. `{ members: 'Members (3)' }` with waiting requests. */
		labels?: Partial<Record<GroupTab, string>>;
		class?: string;
		children: Snippet<[GroupTab]>;
	} = $props();
	let items = $derived(
		groupTabs(tabs).map((tab) => ({ value: tab, label: labels[tab] ?? groupTabLabels[tab] }))
	);
</script>

{#snippet panel(tab: string)}{@render children(tab as GroupTab)}{/snippet}

<Tabs
	{items}
	bind:value={() => value ?? '', (tab) => (value = tab as GroupTab)}
	label="Sections"
	class={className}
	children={panel}
/>
