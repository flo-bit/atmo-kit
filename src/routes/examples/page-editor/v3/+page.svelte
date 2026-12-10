<script lang="ts">
	// The finished prototype: the page is the editor. One + adds, settings open next to the thing,
	// and a sidebar holds the structure (sections, pages, page settings).
	import { tick } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { page } from '$app/state';
	import {
		Button,
		Icon,
		IconButton,
		Modal,
		ToggleGroup,
		ToggleGroupItem,
		WorkspaceSidebar
	} from '#lib';
	import {
		Ellipsis,
		Monitor,
		PanelLeft,
		Redo2,
		Smartphone,
		Trash2,
		Undo2
	} from '@sketchyicons/svelte';
	import {
		cellOf,
		iconOf,
		kindOf,
		looksLikeLink,
		siteOf,
		sizes,
		widthOf,
		type PageNode
	} from '../shared/editor.svelte.js';
	import Frame from '../shared/Frame.svelte';
	import Section from '../shared/Section.svelte';
	import Sheet from '../shared/Sheet.svelte';
	import AddButton, { type AddKind } from './AddButton.svelte';
	import Chooser from './Chooser.svelte';
	import Grid from './Grid.svelte';
	import Rows from './Rows.svelte';
	import Settings from './Settings.svelte';
	import Sidebar from './Sidebar.svelte';
	import Inline from './Inline.svelte';
	import { hosts } from './registry.js';
	import { Editor, type PublishState } from './editor.svelte.js';

	const fail = page.url.searchParams.get('publish');
	const ed = new Editor(
		siteOf(page.url),
		fail === 'conflict' || fail === 'error' ? (fail as PublishState) : null,
		page.url.searchParams.get('host') === 'social' ? hosts.social : hosts.page
	);

	const small = new MediaQuery('(width < 48rem)', false);
	const coarse = new MediaQuery('(pointer: coarse)', false);
	let touch = $derived(small.current || coarse.current);
	/** The arrangement being edited; a screen starts with its own. */
	let choice = $state<'desktop' | 'phone' | null>(null);
	let device = $derived(choice ?? (small.current ? 'phone' : 'desktop'));
	let viewport = $state(0);
	const DESKTOP = 1024;
	let scaled = $derived(small.current && device === 'desktop');
	let pageHeight = $state(0);
	$effect(() => {
		ed.phone = touch;
		ed.bp = device === 'phone' ? 'default' : 'wide';
		ed.zoom = scaled && viewport ? viewport / DESKTOP : 1;
	});
	$effect(() => ed.observe());

	let sidebar = $state(false);
	let view = $state('sections');
	/** The three add buttons are out. */
	let choosing = $state(false);
	/** The chooser that is open, if one is. */
	let adding = $state<AddKind | null>(null);
	let plus = $state<HTMLButtonElement | null>(null);
	/** Set when the chooser added something, so the focus goes to it rather than back to the +. */
	let added = false;
	let anchor = $state<HTMLElement | null>(null);
	$effect(() => {
		const id = ed.selected;
		void tick().then(() => {
			anchor = id
				? document.querySelector<HTMLElement>(`[data-settings="${id}"], [data-node="${id}"]`)
				: null;
			if (ed.settingsOpen && small.current)
				anchor?.scrollIntoView({ block: 'start', behavior: 'smooth' });
		});
	});
	let selected = $derived(ed.selectedNode);
	let selectedCard = $derived(selected && ed.find(selected.id)?.parent ? selected : undefined);
	let side = $derived(ed.profilePosition === 'side' && device === 'desktop' && !scaled);

	function add(to: AddKind) {
		if (to === 'elements') ed.select(null);
		if (small.current) sidebar = false;
		choosing = false;
		adding = to;
	}
	/** After adding: focus what was added, and start typing into a new text. */
	function focusAdded() {
		const id = ed.selected ?? ed.currentId;
		const node = id && document.querySelector<HTMLElement>(`[data-node="${id}"]`);
		if (!node) return;
		node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
		// Open settings keep the focus; closing them gives it to the card.
		if (ed.settingsOpen) return;
		node.focus({ preventScroll: true });
		if (ed.selected) node.querySelector<HTMLElement>('[data-inline]')?.click();
	}
	/** Where focus goes when a chooser or settings close: the card, never the + it came from. */
	function closeFocus(event: Event) {
		const id = ed.selected;
		event.preventDefault();
		if (!added && !id) return plus?.focus();
		if (added) {
			added = false;
			return void setTimeout(focusAdded, 60);
		}
		document.querySelector<HTMLElement>(`[data-node="${id}"]`)?.focus({ preventScroll: true });
	}
	function onslot(
		section: PageNode,
		cell: { x: number; y: number; width?: number; height?: number }
	) {
		ed.select(null);
		ed.currentId = section.id;
		ed.slot = { section: section.id, width: 1, height: 1, ...cell };
		adding = 'elements';
	}
	/** Keys every card shares. */
	function onkey(event: KeyboardEvent, node: PageNode) {
		if (event.key === 'Enter' || event.key === ' ') ed.select(node.id, true);
		else if (event.key === 'Backspace' || event.key === 'Delete') ed.remove(node.id);
		else return false;
		event.preventDefault();
		return true;
	}
	const editing = (target: EventTarget | null) =>
		!!(target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable=true]');
	function keydown(event: KeyboardEvent) {
		const mod = event.metaKey || event.ctrlKey;
		const key = event.key.toLowerCase();
		if (mod && key === 's') {
			event.preventDefault();
			if (ed.dirty) ed.publishNow();
		} else if (mod && (key === 'z' || key === 'y') && !editing(event.target)) {
			event.preventDefault();
			if (key === 'y' || event.shiftKey) ed.redoStep();
			else ed.undoStep();
		} else if (event.key === 'Escape') {
			// A text field takes Escape for itself; it still means "done" here.
			if (event.defaultPrevented && !(event.target as HTMLElement).isContentEditable) return;
			if ((event.target as HTMLElement).closest('[role=dialog]')) return;
			(document.activeElement as HTMLElement | null)?.blur();
			ed.select(null);
		}
	}
	function paste(event: ClipboardEvent) {
		const text = event.clipboardData?.getData('text/plain').trim() ?? '';
		if (editing(event.target) || !looksLikeLink(text)) return;
		event.preventDefault();
		ed.addFromUrl(text);
	}
	const hold = (down: boolean) => () => ed.hold(down);
	let docked = $derived(sidebar && !small.current);
	const titles: Record<AddKind, string> = {
		elements: 'Add',
		sections: 'Add a section',
		page: 'Add a page'
	};
</script>

<svelte:window
	onkeydown={keydown}
	onpaste={paste}
	onpointerdown={hold(true)}
	onpointerup={hold(false)}
	onpointercancel={hold(false)}
/>

{#snippet structure()}
	<Sidebar
		{ed}
		bind:view
		onadd={() => add('sections')}
		onopen={() => small.current && (sidebar = false)}
	/>
{/snippet}

<Frame
	{ed}
	title="v3"
	preview
	takesOver
	class="[--atmo-nav-top:3.25rem] [--atmo-sidebar-width:238px]"
>
	<header
		class="sticky top-0 z-30 flex items-center gap-1 border-b border-base-300 bg-base-50 px-2 py-1.5 dark:border-base-800 dark:bg-base-925"
	>
		<IconButton label="Structure" aria-expanded={sidebar} onclick={() => (sidebar = !sidebar)}
			><Icon img={PanelLeft} size={18} /></IconButton
		>
		<IconButton label="Undo" disabled={!ed.canUndo} onclick={() => ed.undoStep()}
			><Icon img={Undo2} size={18} /></IconButton
		>
		<IconButton label="Redo" disabled={!ed.canRedo} onclick={() => ed.redoStep()}
			><Icon img={Redo2} size={18} /></IconButton
		>
		<span class="flex-1"></span>
		<ToggleGroup
			aria-label="Arrangement"
			value={device}
			onValueChange={(value) => value && (choice = value as 'desktop' | 'phone')}
		>
			<ToggleGroupItem value="desktop" aria-label="Desktop"
				><Icon img={Monitor} size={16} /></ToggleGroupItem
			>
			<ToggleGroupItem value="phone" aria-label="Phone"
				><Icon img={Smartphone} size={16} /></ToggleGroupItem
			>
		</ToggleGroup>
		<span class="flex-1"></span>
		<Button
			size="sm"
			class="min-w-22"
			loading={ed.publish === 'saving'}
			disabled={!ed.dirty && ed.publish !== 'saving'}
			onclick={() => ed.publishNow()}
			>{ed.publish === 'saving' ? 'Publishing' : ed.dirty ? 'Publish' : 'Published'}</Button
		>
	</header>

	{#if ed.draft}
		<div
			role="status"
			class="flex flex-wrap items-center justify-center gap-x-3 border-b border-base-300 px-4 py-1.5 text-[.8125rem] dark:border-base-800"
		>
			This is the newer version. Your edits are kept.
			<span class="flex">
				<Button variant="link" size="sm" class="px-2" onclick={() => ed.reapply()}>Reapply</Button>
				<Button variant="link" size="sm" class="px-2" onclick={() => (ed.draft = null)}
					>Discard</Button
				>
			</span>
		</div>
	{/if}

	{#if sidebar || small.current}
		<!-- On a wide screen it shows while it is mounted; on a phone it is a drawer that swipes. -->
		<WorkspaceSidebar
			label="Structure"
			bind:open={() => sidebar, (value) => small.current && (sidebar = value)}
			class="transition-[translate,opacity] duration-200 motion-reduce:transition-none max-md:top-3 starting:-translate-x-3 starting:opacity-0"
		>
			{@render structure()}
		</WorkspaceSidebar>
	{/if}

	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
	<!-- The page's background fills the whole viewport, under and beside the floating sidebar. -->
	<main
		bind:clientWidth={viewport}
		inert={ed.publish === 'saving'}
		data-look={ed.theme.look}
		class={[
			'min-h-[calc(100dvh-3.25rem)] overflow-x-clip',
			'transition-[padding] duration-200 motion-reduce:transition-none',
			docked && 'pl-[calc(var(--atmo-sidebar-width)+12px)]',
			device === 'phone' && !small.current ? 'bg-base-200 py-6 dark:bg-base-950' : 'pe-page'
		]}
		style:height={scaled ? `${Math.max(pageHeight * ed.zoom, 500)}px` : undefined}
		onclick={() => ed.select(null)}
	>
		<div
			bind:clientHeight={pageHeight}
			data-look={ed.theme.look}
			class={[
				'pe-page mx-auto grid grid-cols-1 content-start gap-10 px-5 pt-10 pb-40 sm:px-10',
				device === 'phone' && !small.current
					? 'min-h-[40rem] max-w-[390px] rounded-panel !px-5'
					: 'min-h-[calc(100dvh-3.25rem)]',
				scaled && 'origin-top-left !px-10'
			]}
			style:width={scaled ? `${DESKTOP}px` : undefined}
			style:transform={scaled ? `scale(${ed.zoom})` : undefined}
		>
			{#if ed.menuPages.length}
				<nav
					class={['mx-auto -mt-4 flex w-full flex-wrap gap-1', side ? 'max-w-6xl' : 'max-w-5xl']}
					aria-label="Pages"
				>
					{#each ed.menuPages as item (item.uri)}
						{#if item === ed.page}
							<Inline
								bind:value={() => ed.pageTitle(item), (value) => ed.rename(item, value)}
								label="Page title"
								placeholder="Title"
								class="min-h-8.5 max-w-48 px-3 py-1.5 text-xs leading-[1.375rem] font-medium"
							/>
						{:else}
							<Button
								variant="ghost"
								size="sm"
								onclick={(event) => {
									event.stopPropagation();
									ed.open(item);
								}}>{ed.pageTitle(item)}</Button
							>
						{/if}
					{/each}
				</nav>
			{/if}
			<div class={side ? 'mx-auto w-full max-w-6xl lg:flex lg:items-start lg:gap-12' : 'contents'}>
				{#if ed.profileNode}
					<div
						class={[
							'mx-auto w-full max-w-xl',
							side &&
								'max-lg:mb-10 lg:sticky lg:top-24 lg:w-60 lg:shrink-0 lg:[&>div>div]:items-start lg:[&>div>div]:text-left'
						]}
					>
						<Section {ed} node={ed.profileNode} />
					</div>
				{/if}
				<div class={side ? 'grid min-w-0 flex-1 grid-cols-1 content-start gap-10' : 'contents'}>
					{#each ed.content as section (section.id)}
						{@const kind = kindOf(section)}
						{@const current = ed.several && ed.section === section}
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<section
							data-node={section.id}
							aria-current={current ? 'true' : undefined}
							class={[
								'relative mx-auto w-full scroll-mt-20 rounded-xl outline-offset-[14px]',
								widthOf(section),
								ed.several && 'outline-1 outline-transparent',
								current && '!outline-base-400 outline-dashed dark:!outline-base-600',
								ed.selected === section.id && '!outline-accent-600 dark:!outline-accent-400'
							]}
							onclick={(event) => {
								event.stopPropagation();
								if (ed.selected) ed.select(null);
								ed.currentId = section.id;
							}}
						>
							{#if current}
								<button
									type="button"
									data-settings={section.id}
									aria-label="{ed.sectionName(section)}, section settings"
									class="absolute -top-[26px] left-0 z-10 flex h-6 cursor-pointer items-center gap-1.5 rounded-full border border-base-300 bg-base-50 px-2.5 text-xs text-base-700 outline-accent-700 hover:text-base-950 focus-visible:outline-2 dark:border-base-700 dark:bg-base-900 dark:text-base-300 dark:outline-accent-300 dark:hover:text-base-50"
									style:transform={scaled ? `scale(${1 / ed.zoom})` : undefined}
									style:transform-origin="bottom left"
									onclick={(event) => {
										event.stopPropagation();
										ed.select(section.id, true);
									}}
								>
									<Icon img={iconOf(section)} size={13} />{ed.sectionName(section)}
								</button>
							{/if}
							{#if kind === 'grid' || kind === 'links'}
								{#if kind === 'grid'}
									<Grid {ed} {section} {touch} {onslot} {onkey} />
								{:else}
									<Rows
										{ed}
										{section}
										{touch}
										onadd={(target) => onslot(target, { x: 0, y: 0 })}
										{onkey}
									/>
								{/if}
							{:else}
								<Section {ed} node={{ ...section, label: undefined }} />
							{/if}
						</section>
					{/each}
					{#if !ed.content.length}
						<p class="py-10 text-center text-sm opacity-60">
							Nothing here yet. Add something with the +.
						</p>
					{/if}
				</div>
			</div>
		</div>
	</main>

	{#if selected}
		<Sheet
			bind:open={() => ed.settingsOpen && !!anchor, (value) => (ed.settingsOpen = value)}
			onCloseAutoFocus={closeFocus}
			title={ed.nameOf(selected)}
			{anchor}
			side={selectedCard ? 'right' : 'bottom'}
			align="start"
		>
			{#key selected.id}<Settings {ed} node={selected} />{/key}
		</Sheet>
	{/if}

	{#if touch && selectedCard && !ed.settingsOpen}
		{@const node = selectedCard}
		{@const cell = cellOf(node, ed.bp)}
		{@const inGrid = kindOf(ed.find(node.id)?.parent ?? node) === 'grid'}
		<div
			class={[
				'fixed bottom-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-panel border border-base-300 bg-base-50 p-1.5 dark:border-base-800 dark:bg-base-900',
				docked && 'ml-[calc(var(--atmo-sidebar-width)/2+6px)]'
			]}
			role="toolbar"
			aria-label={ed.nameOf(node)}
		>
			{#if inGrid}
				{#each sizes as size (size.label)}
					<IconButton
						label={size.label}
						aria-pressed={cell.width === size.width && cell.height === size.height}
						class="aria-pressed:text-accent-700 dark:aria-pressed:text-accent-300"
						onclick={() => ed.resize(node, size.width, size.height)}
					>
						<span
							class="rounded-[3px] bg-current"
							style:width="{size.width * 5}px"
							style:height="{size.height * 5}px"
						></span>
					</IconButton>
				{/each}
			{/if}
			<IconButton label="Settings" onclick={() => (ed.settingsOpen = true)}
				><Icon img={Ellipsis} size={18} /></IconButton
			>
			<IconButton label="Delete" class="red" onclick={() => ed.remove(node.id)}
				><Icon img={Trash2} size={18} /></IconButton
			>
		</div>
	{:else}
		<AddButton bind:open={choosing} bind:ref={plus} onchoose={add} />
	{/if}
	<Sheet
		bind:open={() => !!adding && !!plus, (value) => !value && ((adding = null), (ed.slot = null))}
		title={adding === 'elements' && ed.several && ed.section
			? `Add to ${ed.sectionName(ed.section)}`
			: titles[adding ?? 'elements']}
		anchor={plus}
		side="top"
		align="end"
		full={adding === 'elements'}
		onCloseAutoFocus={closeFocus}
		class={adding === 'elements' ? 'w-[28rem]' : 'w-80'}
	>
		{#if adding}
			<Chooser
				{ed}
				kind={adding}
				ondone={() => {
					added = true;
					adding = null;
				}}
			/>
		{/if}
	</Sheet>

	<Modal
		bind:open={() => ed.publish === 'conflict', (value) => !value && ed.dismissPublish()}
		title="This site changed somewhere else"
		description="It was published from another device or app while you were editing. Nothing was saved."
	>
		<div class="grid gap-2 sm:grid-cols-2">
			<Button variant="secondary" data-autofocus onclick={() => ed.reload()}>Reload</Button>
			<Button class="red" onclick={() => ed.publishNow(true)}>Overwrite</Button>
			<p class="text-xs text-base-600 dark:text-base-400">
				Shows the other version. Your edits are kept to reapply.
			</p>
			<p class="text-xs text-base-600 max-sm:-order-1 max-sm:hidden dark:text-base-400">
				Publishes yours and replaces the other version.
			</p>
		</div>
	</Modal>
</Frame>
