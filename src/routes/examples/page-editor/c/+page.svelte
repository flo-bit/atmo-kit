<script lang="ts">
	// C, outline: the page as a list on the left (the whole screen on a phone), the real page
	// beside it as a live preview. Cards follow their order; nothing is dragged on the page.
	import { tick } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { page } from '$app/state';
	import { Button, Icon, IconButton, Select, Surface, ToggleGroup, ToggleGroupItem } from '#lib';
	import { Eye, Monitor, Palette, Pencil, Plus, Smartphone } from '@sketchyicons/svelte';
	import { PageEditor, kindOf, siteOf, widthOf, type PageNode } from '../shared/editor.svelte.js';
	import AddMenu from '../shared/AddMenu.svelte';
	import Frame from '../shared/Frame.svelte';
	import LookPanel from '../shared/LookPanel.svelte';
	import Publish from '../shared/Publish.svelte';
	import Section from '../shared/Section.svelte';
	import Sheet from '../shared/Sheet.svelte';
	import Row from './Row.svelte';

	const ed = new PageEditor(siteOf(page.url));
	ed.useFlow();

	const small = new MediaQuery('(width < 48rem)', false);
	let view = $state('edit');
	let device = $state('desktop');
	let look = $state(false);
	/** The section whose add menu is open, or `page` for the one at the end. */
	let adding = $state<string | null>(ed.cardCount ? null : 'page');
	$effect(() => {
		ed.bp = small.current || device === 'phone' ? 'default' : 'wide';
	});
	// Something chosen on the page opens in the outline, and the other way round.
	$effect(() => {
		const id = ed.selected;
		if (!id) return;
		if (small.current && view === 'preview') view = 'edit';
		void tick().then(() => {
			const options = { block: 'nearest', inline: 'nearest', behavior: 'smooth' } as const;
			document.querySelector(`[data-outline="${id}"]`)?.scrollIntoView(options);
			document.querySelector(`[data-node="${id}"]`)?.scrollIntoView(options);
		});
	});
	const holdsCards = (node: PageNode) => ['grid', 'links'].includes(kindOf(node));
	let content = $derived(ed.sections.filter((section) => kindOf(section) !== 'profile'));
	// One cards section reads as a plain list of cards; headers come with the second section.
	let flat = $derived(content.length === 1 && holdsCards(content[0]) && !content[0].label);
	const addRow =
		'flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-ui pr-2.5 pl-7 text-left text-[.8125rem] text-base-600 hover:text-base-950 dark:text-base-400 dark:hover:text-base-50';
</script>

{#snippet addTo(section: PageNode | undefined, label: string)}
	{@const key = section?.id ?? 'page'}
	{#if adding === key}
		<div class="rounded-ui bg-base-50 p-3 dark:bg-base-900">
			<AddMenu {ed} into={section} more={!section} ondone={() => (adding = null)} />
		</div>
	{:else}
		<button type="button" class={addRow} onclick={() => (adding = key)}
			><Icon img={Plus} size={16} />{label}</button
		>
	{/if}
{/snippet}

<Frame {ed} title="Outline" preview>
	<div class="md:grid md:h-dvh md:grid-cols-[22rem_1fr]">
		<Surface
			as="aside"
			aria-label="Outline"
			class={[
				'flex min-w-0 flex-col rounded-none border-0 p-0 max-md:min-h-dvh md:overflow-hidden',
				small.current && view !== 'edit' && 'hidden'
			]}
		>
			<div class="flex items-center gap-1 p-2">
				{#if ed.openPages.length > 1}
					<Select
						aria-label="Page"
						wrapperClass="w-36"
						class="min-h-9 py-1.5"
						value={ed.page.uri}
						onchange={(event) => {
							const next = ed.pages.find((item) => item.uri === event.currentTarget.value);
							if (next) ed.open(next);
						}}
					>
						{#each ed.openPages as item (item.uri)}
							<option value={item.uri}>{ed.pageTitle(item)}</option>
						{/each}
					</Select>
				{/if}
				<span class="flex-1"></span>
				<Sheet bind:open={look} title="Look" align="start" class="w-88">
					{#snippet button({ props })}
						<IconButton {...props} size="sm" label="Look"
							><Icon img={Palette} size={18} /></IconButton
						>
					{/snippet}
					<LookPanel {ed} />
				</Sheet>
				<Publish {ed} />
			</div>
			<div
				class="grid grid-cols-1 content-start gap-0.5 overflow-x-hidden overflow-y-auto p-2 pb-28 md:flex-1"
			>
				{#each ed.sections as section, index (section.id)}
					{#if flat && holdsCards(section)}
						{#each section.children ?? [] as node, at (node.id)}
							<Row {ed} {node} index={at} list={section.children ?? []} parent={section} />
						{/each}
					{:else}
						<Row {ed} node={section} {index} list={ed.sections} />
						{#if holdsCards(section)}
							<div class="ml-4 grid grid-cols-1 gap-0.5">
								{#each section.children ?? [] as node, at (node.id)}
									<Row {ed} {node} index={at} list={section.children ?? []} parent={section} />
								{/each}
								{@render addTo(section, 'Add a card')}
							</div>
						{/if}
					{/if}
				{/each}
				{@render addTo(undefined, 'Add')}
			</div>
		</Surface>

		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
		<main
			class={[
				'relative md:overflow-y-auto',
				small.current && view !== 'preview' && 'hidden',
				device === 'phone' && !small.current && 'bg-base-200 py-6 dark:bg-base-950'
			]}
			onclick={() => ed.select(null)}
		>
			<div
				data-look={ed.theme.look}
				class={[
					'pe-page mx-auto grid min-h-full grid-cols-1 content-start gap-10 px-5 pt-12 pb-32 sm:px-10',
					device === 'phone' && !small.current && 'max-w-[390px] rounded-panel !px-5'
				]}
			>
				{#each ed.sections as section (section.id)}
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<section
						data-node={section.id}
						class={[
							'mx-auto w-full cursor-pointer rounded-xl outline-offset-8 outline-accent-600 dark:outline-accent-400',
							widthOf(section),
							ed.selected === section.id && 'outline-2'
						]}
						onclick={(event) => {
							event.stopPropagation();
							ed.select(section.id);
						}}
					>
						<Section {ed} node={section} free={false} editable={false} />
					</section>
				{/each}
			</div>
			<ToggleGroup
				bind:value={device}
				aria-label="Preview size"
				class="fixed right-4 bottom-4 z-30 max-md:hidden"
			>
				<ToggleGroupItem value="desktop" aria-label="Desktop"
					><Icon img={Monitor} size={16} /></ToggleGroupItem
				>
				<ToggleGroupItem value="phone" aria-label="Phone"
					><Icon img={Smartphone} size={16} /></ToggleGroupItem
				>
			</ToggleGroup>
		</main>
	</div>
	<Button
		variant="secondary"
		class="fixed bottom-4 left-1/2 z-30 -translate-x-1/2 md:hidden"
		onclick={() => (view = view === 'edit' ? 'preview' : 'edit')}
	>
		<Icon img={view === 'edit' ? Eye : Pencil} size={16} />{view === 'edit' ? 'Preview' : 'Edit'}
	</Button>
</Frame>
