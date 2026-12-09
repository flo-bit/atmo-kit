<script lang="ts">
	// B, blocks: the page is a document. Every section is a block with a handle; a line at the
	// end takes "/" for the menu of blocks, a pasted link, or plain text.
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import { Button, Icon, IconButton } from '#lib';
	import { GripVertical, Palette, Plus } from '@sketchyicons/svelte';
	import { PageEditor, dragReorder, kindLabel, kindOf, siteOf } from '../shared/editor.svelte.js';
	import Frame from '../shared/Frame.svelte';
	import LookPanel from '../shared/LookPanel.svelte';
	import NodeFields from '../shared/NodeFields.svelte';
	import Publish from '../shared/Publish.svelte';
	import Section from '../shared/Section.svelte';
	import Sheet from '../shared/Sheet.svelte';
	import Slash from './Slash.svelte';

	const ed = new PageEditor(siteOf(page.url));
	// A new page starts as an empty document; the first card makes its grid.
	ed.page.sections = ed.sections.filter((section) => !section.children || section.children.length);
	let look = $state(false);
	/** Where the typing line sits when it was asked for between two blocks. */
	let insertAt = $state<number | null>(null);
	let dragged = false;
	let anchor = $state<HTMLElement | null>(null);
	$effect(() => {
		const id = ed.selected;
		void tick().then(() => {
			anchor = id
				? document.querySelector<HTMLElement>(`[data-grip="${id}"], [data-node="${id}"]`)
				: null;
		});
	});
	const gutter =
		'absolute top-0 -left-10 flex flex-col text-base-500 max-sm:-top-8 max-sm:left-0 max-sm:flex-row sm:opacity-0 sm:group-focus-within/block:opacity-100 sm:group-hover/block:opacity-100';
</script>

<Frame {ed} title="Blocks">
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div data-look={ed.theme.look} class="pe-page min-h-dvh" onclick={() => ed.select(null)}>
		<header class="sticky top-0 z-30 flex items-center gap-1 bg-(--pe-bg) px-3 py-2">
			<nav class="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto" aria-label="Pages">
				{#if ed.openPages.length > 1}
					{#each ed.openPages as item (item.uri)}
						<Button
							variant="ghost"
							size="sm"
							aria-current={item === ed.page ? 'page' : undefined}
							class={item === ed.page ? 'text-base-950 dark:text-base-50' : ''}
							onclick={() => ed.open(item)}>{ed.pageTitle(item)}</Button
						>
					{/each}
					<IconButton size="sm" label="New page" onclick={() => ed.addPage()}
						><Icon img={Plus} size={16} /></IconButton
					>
				{/if}
			</nav>
			<Sheet bind:open={look} title="Look" align="end" class="w-88">
				{#snippet button({ props })}
					<IconButton {...props} size="sm" label="Look"><Icon img={Palette} size={18} /></IconButton
					>
				{/snippet}
				<LookPanel {ed} />
			</Sheet>
			<Publish {ed} />
		</header>

		<div
			class="mx-auto grid max-w-4xl grid-cols-1 gap-10 px-5 pt-8 pb-[60dvh] max-sm:gap-14 sm:px-14 sm:pt-12"
		>
			{#each ed.sections as section, index (section.id)}
				{#if insertAt === index}
					<Slash {ed} at={index} focused ondone={() => (insertAt = null)} />
				{/if}
				<section
					data-row
					data-node={section.id}
					class={[
						'group/block relative rounded-xl outline-offset-8 outline-accent-600 dark:outline-accent-400',
						ed.selected === section.id && 'outline-2'
					]}
				>
					{#if kindOf(section) !== 'profile'}
						<div class={gutter}>
							<IconButton
								size="sm"
								label="Add a block above"
								onclick={(event) => {
									event.stopPropagation();
									insertAt = index;
								}}><Icon img={Plus} size={16} /></IconButton
							>
							<IconButton
								size="sm"
								data-grip={section.id}
								label="Drag to move, click for {kindLabel(section).toLowerCase()} settings"
								class="cursor-grab touch-none"
								onpointerdown={(event) => {
									dragged = false;
									dragReorder(event, index, (from, to) => {
										dragged = true;
										ed.move(ed.sections, from, to);
									});
								}}
								onclick={(event) => {
									event.stopPropagation();
									if (!dragged) ed.select(section.id, true);
								}}><Icon img={GripVertical} size={16} /></IconButton
							>
						</div>
					{/if}
					<Section {ed} node={section} onadd={() => (insertAt = index + 1)} />
				</section>
			{/each}
			{#if insertAt === null || insertAt >= ed.sections.length}
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
				<div onclick={(event) => event.stopPropagation()}>
					{#key insertAt}
						<Slash
							{ed}
							at={ed.sections.length}
							focused={insertAt !== null}
							ondone={() => (insertAt = null)}
						/>
					{/key}
				</div>
			{/if}
		</div>
	</div>

	{#if ed.selectedNode}
		{@const node = ed.selectedNode}
		<Sheet
			bind:open={() => ed.settingsOpen && !!anchor, (value) => (ed.settingsOpen = value)}
			title={kindLabel(node)}
			{anchor}
			side={ed.find(node.id)?.parent ? 'right' : 'bottom'}
			align="start"
		>
			{#key node.id}<NodeFields {ed} {node} />{/key}
		</Sheet>
	{/if}
</Frame>
