<script lang="ts">
	// Structure only: the sections of this page, the pages of the site, and the page's settings.
	import {
		Button,
		Checkbox,
		Icon,
		IconButton,
		Input,
		Label,
		Tabs,
		ToggleGroup,
		ToggleGroupItem
	} from '#lib';
	import { ChevronDown, GripVertical, House, Plus, Trash2 } from '@sketchyicons/svelte';
	import { dragReorder, iconOf, type Page } from '../shared/editor.svelte.js';
	import LookPanel from '../shared/LookPanel.svelte';
	import NodeFields from '../shared/NodeFields.svelte';
	import type { Editor, ProfilePosition } from './editor.svelte.js';

	let {
		ed,
		view = $bindable('sections'),
		onadd,
		onopen
	}: {
		ed: Editor;
		view?: string;
		/** Asks for the chooser, at its sections. */
		onadd: () => void;
		/** A page or section was chosen to look at. */
		onopen: () => void;
	} = $props();

	const id = $props.id();
	const items = [
		{ value: 'sections', label: 'Sections' },
		{ value: 'pages', label: 'Pages' },
		{ value: 'settings', label: 'Page' }
	];
	let openSection = $state<string | null>(null);
	let openPage = $state<string | null>(null);
	let page = $derived(ed.page);
	const row = 'min-w-0 rounded-ui';
	const rowOpen = 'bg-base-50 dark:bg-base-900';
	const grip =
		'grid h-10 w-7 shrink-0 cursor-grab touch-none place-items-center text-base-400 dark:text-base-600';
	const rowButton =
		'flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-ui pr-2.5 text-left text-[.8125rem] outline-accent-700 focus-visible:outline-2 dark:outline-accent-300';
	const field = 'grid gap-1.5';
	const reorder = (event: KeyboardEvent, move: (by: number) => void) => {
		const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
		if (!by || !event.altKey) return;
		event.preventDefault();
		move(by);
	};
</script>

{#snippet pathField(target: Page)}
	<div class={field}>
		<Label for="{id}-path-{target.uri}">Address</Label>
		{#if target.uri === ed.home}
			<Input id="{id}-path-{target.uri}" value="/" disabled />
		{:else}
			<Input
				id="{id}-path-{target.uri}"
				value={target.path}
				autocomplete="off"
				onchange={(event) => {
					ed.setPath(target, event.currentTarget.value);
					event.currentTarget.value = target.path;
				}}
			/>
		{/if}
	</div>
{/snippet}

<Tabs {items} bind:value={view} label="Structure" class="[&>[role=tabpanel]]:pt-4">
	{#snippet children(value)}
		{#if value === 'sections'}
			<div class="grid grid-cols-1 gap-0.5">
				{#each ed.content as section, index (section.id)}
					{@const open = openSection === section.id || !ed.several}
					{@const at = ed.sections.indexOf(section)}
					<div data-row class={[row, open && rowOpen]}>
						<div class="flex items-center">
							<span
								aria-hidden="true"
								class={[grip, !ed.several && 'invisible']}
								onpointerdown={(event) =>
									dragReorder(event, index, (from, to) =>
										ed.move(ed.sections, at - index + from, at - index + to)
									)}><Icon img={GripVertical} size={15} /></span
							>
							<button
								type="button"
								aria-expanded={open}
								aria-current={ed.section === section ? 'true' : undefined}
								class={rowButton}
								onclick={() => {
									openSection = open ? null : section.id;
									ed.currentId = section.id;
									document
										.querySelector(`[data-node="${section.id}"]`)
										?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
								}}
								onkeydown={(event) => reorder(event, (by) => ed.move(ed.sections, at, at + by))}
							>
								<Icon img={iconOf(section)} size={16} class="shrink-0 opacity-70" />
								<span class="min-w-0 flex-1 truncate font-medium">{ed.sectionName(section)}</span>
								{#if ed.several}
									<Icon img={ChevronDown} size={14} class={['opacity-50', open && 'rotate-180']} />
								{/if}
							</button>
						</div>
						{#if open}
							<div class="px-3 pt-1 pb-3">
								<NodeFields {ed} node={section} fixed={!ed.several} />
							</div>
						{/if}
					</div>
				{/each}
				<Button
					variant="ghost"
					class="mt-1 justify-start"
					onclick={() => {
						ed.setSeveral(true);
						onadd();
					}}><Icon img={Plus} size={16} />{ed.several ? 'Add section' : 'More sections'}</Button
				>
			</div>
		{:else if value === 'pages'}
			<div class="grid grid-cols-1 gap-0.5">
				{#each ed.openPages as item, index (item.uri)}
					{@const open = openPage === item.uri}
					<div data-row class={[row, open && rowOpen]}>
						<div class="flex items-center">
							<span
								aria-hidden="true"
								class={grip}
								onpointerdown={(event) =>
									dragReorder(event, index, (from, to) => ed.movePage(from, to))}
								><Icon img={GripVertical} size={15} /></span
							>
							<button
								type="button"
								aria-current={item === ed.page ? 'page' : undefined}
								class={rowButton}
								onclick={() => {
									ed.open(item);
									onopen();
								}}
								onkeydown={(event) => reorder(event, (by) => ed.movePage(index, index + by))}
							>
								<span
									class={[
										'min-w-0 truncate',
										item === ed.page ? 'font-medium' : 'text-base-600 dark:text-base-400'
									]}>{ed.pageTitle(item)}</span
								>
								{#if item.uri === ed.home}
									<Icon img={House} size={14} label="Home" class="shrink-0 opacity-60" />
								{/if}
							</button>
							<IconButton
								size="sm"
								label="{ed.pageTitle(item)} settings"
								aria-expanded={open}
								onclick={() => (openPage = open ? null : item.uri)}
								><Icon img={ChevronDown} size={14} class={open ? 'rotate-180' : ''} /></IconButton
							>
						</div>
						{#if open}
							<div class="grid gap-4 px-3 pt-1 pb-3">
								<div class={field}>
									<Label for="{id}-title-{item.uri}">Title</Label>
									<Input
										id="{id}-title-{item.uri}"
										value={ed.pageTitle(item)}
										oninput={(event) => ed.rename(item, event.currentTarget.value)}
									/>
								</div>
								{@render pathField(item)}
								<Label>
									<Checkbox
										checked={ed.menu.includes(item.uri)}
										onchange={(event) => ed.setInMenu(item, event.currentTarget.checked)}
									/>In the menu
								</Label>
								{#if item.uri !== ed.home}
									<div class="-mx-1 -mb-1 flex items-center">
										<Button variant="ghost" size="sm" onclick={() => ed.setHome(item)}
											><Icon img={House} size={15} />Make home</Button
										>
										<IconButton
											size="sm"
											label="Delete page"
											class="red ml-auto"
											onclick={() => ed.removePage(item)}
											><Icon img={Trash2} size={16} /></IconButton
										>
									</div>
								{/if}
							</div>
						{/if}
					</div>
				{/each}
				<Button
					variant="ghost"
					class="mt-1 justify-start"
					onclick={() => (openPage = ed.addPage().uri)}
					><Icon img={Plus} size={16} />Add page</Button
				>
			</div>
		{:else}
			<div class="grid gap-5 px-1">
				<div class={field}>
					<Label for="{id}-title">Title</Label>
					<Input
						id="{id}-title"
						value={page.title ?? ''}
						placeholder={ed.pageTitle(page)}
						oninput={(event) => ed.rename(page, event.currentTarget.value)}
					/>
				</div>
				{@render pathField(page)}
				<div class={field}>
					<span class="text-[.8125rem] font-medium">Profile</span>
					<ToggleGroup
						class="w-fit"
						aria-label="Profile"
						value={ed.profilePosition}
						onValueChange={(position) =>
							position && (ed.profilePosition = position as ProfilePosition)}
					>
						<ToggleGroupItem value="top">Top</ToggleGroupItem>
						<ToggleGroupItem value="side">Side</ToggleGroupItem>
						<ToggleGroupItem value="none">Off</ToggleGroupItem>
					</ToggleGroup>
				</div>
				<Label>
					<Checkbox
						checked={ed.several}
						disabled={ed.content.length > 1}
						onchange={(event) => ed.setSeveral(event.currentTarget.checked)}
					/>Several sections
				</Label>
				<div class="border-t border-base-300 pt-5 dark:border-base-800">
					<LookPanel {ed} />
				</div>
			</div>
		{/if}
	{/snippet}
</Tabs>
