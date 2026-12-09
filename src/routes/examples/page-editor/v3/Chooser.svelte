<script lang="ts">
	// The one place things are added from. Type to search everything, paste an address to get the
	// element it is, or browse: the common elements first, then the other groups. What it offers
	// is the host's list of element types.
	import { Button, Icon, Input, Tabs, ToggleGroup, ToggleGroupItem } from '#lib';
	import { CornerDownLeft, FilePlus, type IconNode } from '@sketchyicons/svelte';
	import { looksLikeLink } from '../shared/editor.svelte.js';
	import type { Editor } from './editor.svelte.js';
	import { sectionTypes, type ElementType } from './registry.js';

	let {
		ed,
		tab = $bindable('elements'),
		ondone
	}: { ed: Editor; tab?: string; ondone: () => void } = $props();

	let query = $state('');
	let active = $state(0);
	let title = $state('');
	let fitting = $derived(ed.fitting);
	let groups = $derived([...new Set(ed.elements.map((entry) => entry.meta.group))]);
	let group = $state('');
	let shownGroup = $derived(groups.includes(group) ? group : groups[0]);
	let inGroup = $derived(ed.elements.filter((entry) => entry.meta.group === shownGroup));
	let items = $derived([
		{ value: 'elements', label: 'Elements' },
		...(ed.several ? [{ value: 'sections', label: 'Sections' }] : []),
		{ value: 'page', label: 'Page' }
	]);
	const addSection = (id: string) =>
		id === 'posts' || id === 'blog' || id === 'events'
			? ed.addList(id)
			: void ed.addSection(id as 'grid' | 'links' | 'text');

	type Result = {
		key: string;
		name: string;
		icon: IconNode;
		hint: string;
		disabled?: boolean;
		run: () => void;
	};
	let text = $derived(query.trim());
	let link = $derived(looksLikeLink(text) ? ed.detect(text) : undefined);
	let results = $derived.by((): Result[] => {
		if (!text) return [];
		if (link)
			return [
				{
					key: 'link',
					name: `Add as ${link.entry.meta.name}`,
					icon: link.entry.meta.icon,
					hint: '',
					run: () => void ed.addElement(link.entry, link.init)
				}
			];
		const words = text.toLowerCase().split(/\s+/);
		// Every typed word starts a word of the name, its other names or its group.
		const hit = (name: string, more = '') => {
			const hay = `${name} ${more}`.toLowerCase().split(/[^a-z0-9]+/);
			return words.every((word) => hay.some((part) => part.startsWith(word)));
		};
		// A name that starts with what was typed comes first.
		const rank = (name: string) => (name.toLowerCase().startsWith(words[0]) ? 0 : 1);
		const elements = ed.elements
			.filter((entry) => hit(entry.meta.name, `${entry.meta.keywords} ${entry.meta.group}`))
			.sort(
				(a, b) =>
					Number(!fitting.includes(a)) - Number(!fitting.includes(b)) ||
					rank(a.meta.name) - rank(b.meta.name)
			)
			.map((entry) => ({
				key: entry.type,
				name: entry.meta.name,
				icon: entry.meta.icon,
				hint: fitting.includes(entry) ? entry.meta.group : 'Needs a card grid',
				disabled: !fitting.includes(entry),
				run: () => void ed.addElement(entry)
			}));
		const sections = !ed.several
			? []
			: sectionTypes
					.filter((type) => hit(type.name, `${type.keywords} section`))
					.map((type) => ({
						key: `section-${type.id}`,
						name: type.name,
						icon: type.icon,
						hint: 'Section',
						run: () => addSection(type.id)
					}));
		const page = hit('page', 'new site')
			? [{ key: 'page', name: 'New page', icon: FilePlus, hint: '', run: () => void ed.addPage() }]
			: [];
		return [...elements, ...sections, ...page];
	});
	let usable = $derived(results.filter((result) => !result.disabled));
	$effect(() => {
		if (active >= usable.length) active = 0;
	});

	// Close first: adding selects the new thing, which may open its settings.
	const done = (add: () => void) => {
		ondone();
		add();
		// A new text is ready to type into.
		setTimeout(() => {
			const id = ed.selected ?? ed.currentId;
			const added = document.querySelector<HTMLElement>(`[data-node="${id}"]`);
			added?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
			if (!ed.settingsOpen) added?.querySelector<HTMLElement>('[data-inline]')?.click();
		}, 80);
	};
	const hover =
		'hover:bg-[color-mix(in_srgb,var(--base-100)_75%,var(--base-200))] dark:hover:bg-base-950';
	const tile = `flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-ui px-1 py-2.5 text-center text-xs text-base-700 outline-accent-700 hover:text-base-950 focus-visible:outline-2 disabled:cursor-default disabled:opacity-40 dark:text-base-300 dark:outline-accent-300 dark:hover:text-base-50 ${hover}`;
	const line = `flex min-h-10 w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-ui px-2.5 text-left text-[.8125rem] outline-accent-700 focus-visible:outline-2 disabled:cursor-default disabled:opacity-40 dark:outline-accent-300 ${hover}`;
</script>

{#snippet rows(list: ElementType[])}
	{#if list.length <= 8}
		<div class="grid grid-cols-4 gap-1">
			{#each list as entry (entry.type)}
				<button
					type="button"
					class={tile}
					disabled={!fitting.includes(entry)}
					title={fitting.includes(entry) ? undefined : 'Needs a card grid'}
					onclick={() => done(() => ed.addElement(entry))}
				>
					<Icon img={entry.meta.icon} /><span class="max-w-full truncate">{entry.meta.name}</span>
				</button>
			{/each}
		</div>
	{:else}
		<div class="-mx-1 grid max-h-64 grid-cols-2 gap-x-1 overflow-y-auto overscroll-contain px-1">
			{#each list as entry (entry.type)}
				<button
					type="button"
					class={line}
					disabled={!fitting.includes(entry)}
					title={fitting.includes(entry) ? undefined : 'Needs a card grid'}
					onclick={() => done(() => ed.addElement(entry))}
				>
					<Icon img={entry.meta.icon} size={17} class="shrink-0 opacity-70" /><span class="truncate"
						>{entry.meta.name}</span
					>
				</button>
			{/each}
		</div>
	{/if}
{/snippet}

<div class="grid gap-3">
	<Input
		type="search"
		aria-label="Search, or paste a link"
		placeholder="Search, or paste a link"
		autocomplete="off"
		autocapitalize="off"
		data-autofocus
		bind:value={query}
		onkeydown={(event) => {
			if (event.key === 'Enter' && usable[active]) {
				event.preventDefault();
				done(usable[active].run);
			} else if (usable.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
				event.preventDefault();
				active = (active + (event.key === 'ArrowDown' ? 1 : -1) + usable.length) % usable.length;
			}
		}}
	/>
	{#if text}
		<ul
			role="listbox"
			aria-label="Results"
			class="-mx-1 grid max-h-80 gap-0.5 overflow-y-auto overscroll-contain px-1"
		>
			{#each results as result (result.key)}
				{@const on = usable[active] === result}
				<li role="option" aria-selected={on}>
					<button
						type="button"
						class={[
							line,
							on && 'bg-[color-mix(in_srgb,var(--base-100)_75%,var(--base-200))] dark:bg-base-950'
						]}
						disabled={result.disabled}
						onclick={() => done(result.run)}
					>
						<Icon img={result.icon} size={17} class="shrink-0 opacity-70" />
						<span class="truncate">{result.name}</span>
						<span class="ml-auto shrink-0 text-xs text-base-500">{result.hint}</span>
						{#if on}<Icon img={CornerDownLeft} size={14} class="shrink-0 opacity-50" />{/if}
					</button>
				</li>
			{:else}
				<li class="px-2.5 py-3 text-[.8125rem] text-base-600 dark:text-base-400">
					Nothing called “{text}”.
				</li>
			{/each}
		</ul>
	{:else}
		<Tabs {items} bind:value={tab} label="Add" class="[&>[role=tabpanel]]:pt-3">
			{#snippet children(value)}
				{#if value === 'elements'}
					<div class="grid gap-3">
						{#if groups.length > 1}
							<ToggleGroup
								size="xs"
								aria-label="Group"
								value={shownGroup}
								onValueChange={(next) => next && (group = next)}
							>
								{#each groups as name (name)}
									<ToggleGroupItem size="xs" value={name}>{name}</ToggleGroupItem>
								{/each}
							</ToggleGroup>
						{/if}
						{@render rows(inGroup)}
					</div>
				{:else if value === 'sections'}
					<div class="grid gap-3">
						{#each [...new Set(sectionTypes.map((type) => type.group))] as name (name)}
							<div>
								<p class="mb-1 px-1 text-xs text-base-600 dark:text-base-400">{name}</p>
								<div class="grid grid-cols-4 gap-1">
									{#each sectionTypes.filter((type) => type.group === name) as type (type.id)}
										<button
											type="button"
											class={tile}
											onclick={() => done(() => addSection(type.id))}
										>
											<Icon img={type.icon} />{type.name}
										</button>
									{/each}
								</div>
							</div>
						{/each}
					</div>
				{:else}
					<form
						class="flex gap-2"
						onsubmit={(event) => {
							event.preventDefault();
							done(() => ed.addPage(title));
						}}
					>
						<Input aria-label="Page title" placeholder="Page title" bind:value={title} />
						<Button type="submit" class="shrink-0">Add page</Button>
					</form>
				{/if}
			{/snippet}
		</Tabs>
	{/if}
</div>
