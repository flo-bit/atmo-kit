<script lang="ts">
	// A, inline: the page is the editor. Settings open next to the thing, as a popover, or as a
	// sheet on a phone. One small bar at the bottom adds things and changes the look.
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import { Button, Icon, IconButton } from '#lib';
	import { Ellipsis, Palette, Plus } from '@sketchyicons/svelte';
	import {
		PageEditor,
		kindLabel,
		kindOf,
		siteOf,
		widthOf,
		type PageNode
	} from '../shared/editor.svelte.js';
	import AddMenu from '../shared/AddMenu.svelte';
	import Frame from '../shared/Frame.svelte';
	import LookPanel from '../shared/LookPanel.svelte';
	import NodeFields from '../shared/NodeFields.svelte';
	import Publish from '../shared/Publish.svelte';
	import Section from '../shared/Section.svelte';
	import Sheet from '../shared/Sheet.svelte';

	const ed = new PageEditor(siteOf(page.url));
	let adding = $state(false);
	let look = $state(false);
	let anchor = $state<HTMLElement | null>(null);
	$effect(() => {
		const id = ed.selected;
		void tick().then(() => {
			anchor = id
				? document.querySelector<HTMLElement>(`[data-settings="${id}"], [data-node="${id}"]`)
				: null;
			if (ed.settingsOpen && window.innerWidth < 640)
				anchor?.scrollIntoView({ block: 'start', behavior: 'smooth' });
		});
	});
	function addTo(section: PageNode) {
		ed.select(section.id, false);
		adding = true;
	}
	let content = $derived(ed.sections.filter((section) => kindOf(section) !== 'profile'));
	// Sections get their own controls once the page has more than one.
	let structured = $derived(content.length > 1);
	let empty = $derived(ed.cardCount === 0 && content.every((section) => !!section.children));
</script>

<Frame {ed} title="Inline">
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		data-look={ed.theme.look}
		class="pe-page grid min-h-dvh grid-cols-1 content-start gap-10 px-5 pt-12 pb-40 sm:px-10 sm:pt-16"
		onclick={() => ed.select(null)}
	>
		{#if ed.openPages.length > 1}
			<nav class="mx-auto -mt-6 flex w-full max-w-5xl gap-1 text-sm" aria-label="Pages">
				{#each ed.openPages as item (item.uri)}
					<Button
						variant="ghost"
						size="sm"
						aria-current={item === ed.page ? 'page' : undefined}
						class={item === ed.page ? 'text-base-950 dark:text-base-50' : ''}
						onclick={() => ed.open(item)}>{ed.pageTitle(item)}</Button
					>
				{/each}
			</nav>
		{/if}
		{#each ed.sections as section (section.id)}
			<section
				data-node={section.id}
				class={[
					'group/section relative mx-auto w-full scroll-mt-6 rounded-xl outline-offset-8 outline-accent-600 dark:outline-accent-400',
					widthOf(section),
					ed.selected === section.id && 'outline-2'
				]}
			>
				{#if structured && kindOf(section) !== 'profile'}
					<div
						class="absolute -top-9 right-0 flex opacity-60 sm:opacity-0 sm:group-focus-within/section:opacity-100 sm:group-hover/section:opacity-100"
					>
						{#if section.children && !section.generatedChildren}
							<IconButton
								size="sm"
								label="Add a card here"
								onclick={(event) => {
									event.stopPropagation();
									addTo(section);
								}}><Icon img={Plus} size={18} /></IconButton
							>
						{/if}
						<IconButton
							size="sm"
							data-settings={section.id}
							label="{kindLabel(section)} settings"
							onclick={(event) => {
								event.stopPropagation();
								ed.select(section.id, true);
							}}><Icon img={Ellipsis} size={18} /></IconButton
						>
					</div>
				{/if}
				<Section {ed} node={section} onadd={empty ? undefined : addTo} />
			</section>
		{/each}
		{#if empty}
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<div class="mx-auto w-full max-w-sm" onclick={(event) => event.stopPropagation()}>
				<AddMenu {ed} more={false} />
			</div>
		{/if}
	</div>

	{#if ed.selectedNode}
		{@const node = ed.selectedNode}
		<Sheet
			bind:open={() => ed.settingsOpen && !!anchor, (value) => (ed.settingsOpen = value)}
			title={kindLabel(node)}
			{anchor}
			side={ed.find(node.id)?.parent ? 'right' : 'bottom'}
			align={ed.find(node.id)?.parent ? 'start' : 'end'}
		>
			{#key node.id}<NodeFields {ed} {node} />{/key}
		</Sheet>
	{/if}

	<div
		class="fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-panel border border-base-300 bg-base-50 p-1.5 dark:border-base-800 dark:bg-base-900"
	>
		<Sheet bind:open={adding} title="Add" side="top">
			{#snippet button({ props })}
				<IconButton {...props} label="Add" variant="primary"><Icon img={Plus} /></IconButton>
			{/snippet}
			<AddMenu {ed} ondone={() => (adding = false)} />
		</Sheet>
		<Sheet bind:open={look} title="Look" side="top" class="w-88">
			{#snippet button({ props })}
				<IconButton {...props} label="Look"><Icon img={Palette} /></IconButton>
			{/snippet}
			<LookPanel {ed} />
		</Sheet>
		<Publish {ed} />
	</div>
</Frame>
