<script lang="ts">
	// What the three add buttons open. Elements: search with other names, paste a link to get the
	// element it is, or browse every group in one list. Sections: the section types, or the switch
	// that allows several. Page: a title.
	import { Button, Checkbox, Icon, Input, Label } from '#lib';
	import { CornerDownLeft, type IconNode } from '@sketchyicons/svelte';
	import { looksLikeLink } from '../shared/editor.svelte.js';
	import type { Editor } from './editor.svelte.js';
	import { sectionTypes, type ElementType } from './registry.js';
	import type { AddKind } from './AddButton.svelte';

	let {
		ed,
		kind,
		ondone
	}: {
		ed: Editor;
		kind: AddKind;
		/** Something was added; the chooser closes. */
		ondone: () => void;
	} = $props();

	let query = $state('');
	let active = $state(0);
	let title = $state('');
	let list = $state<HTMLElement>();
	let fitting = $derived(ed.fitting);
	let groups = $derived(
		[...new Set(ed.elements.map((entry) => entry.meta.group))].map((name) => ({
			name,
			entries: ed.elements.filter((entry) => entry.meta.group === name)
		}))
	);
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
		return ed.elements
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
	});
	let usable = $derived(results.filter((result) => !result.disabled));
	$effect(() => {
		if (active >= usable.length) active = 0;
	});

	const done = (add: () => void) => {
		add();
		ondone();
	};
	const jump = (name: string) =>
		list
			?.querySelector(`[data-group="${name}"]`)
			?.scrollIntoView({ block: 'start', behavior: 'smooth' });

	/** Arrow keys move through the tiles as a grid; up from the first row goes back to search. */
	function tileKeys(event: KeyboardEvent) {
		const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[event.key];
		if (!step || !list) return;
		const tiles = [...list.querySelectorAll<HTMLElement>('[data-tile]:not(:disabled)')];
		const at = tiles.indexOf(event.target as HTMLElement);
		if (at < 0) return;
		event.preventDefault();
		const grid = (event.target as HTMLElement).closest<HTMLElement>('[data-tiles]');
		const columns = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 4;
		const by = Math.abs(step) === 4 ? Math.sign(step) * columns : step;
		const next = at + by;
		if (next < 0) return list.parentElement?.querySelector<HTMLElement>('input')?.focus();
		tiles[Math.min(next, tiles.length - 1)]?.focus();
	}

	const hover =
		'hover:bg-[color-mix(in_srgb,var(--base-100)_75%,var(--base-200))] dark:hover:bg-base-950';
	const tile = `flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-ui px-1 pt-3 pb-2.5 text-center text-xs leading-tight text-base-700 outline-accent-700 hover:text-base-950 focus-visible:outline-2 disabled:cursor-default disabled:opacity-40 dark:text-base-300 dark:outline-accent-300 dark:hover:text-base-50 ${hover}`;
	const line = `flex min-h-10 w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-ui px-2.5 text-left text-[.8125rem] outline-accent-700 focus-visible:outline-2 disabled:cursor-default disabled:opacity-40 dark:outline-accent-300 ${hover}`;
	const heading = 'px-1 pt-3 pb-1 text-xs font-medium text-base-600 dark:text-base-400';
</script>

{#snippet tiles(
	wide: boolean,
	entries: { key: string; name: string; icon: IconNode; disabled?: boolean; run: () => void }[]
)}
	<div data-tiles class={['grid gap-1', wide ? 'grid-cols-4' : 'grid-cols-3 sm:grid-cols-4']}>
		{#each entries as entry (entry.key)}
			<button
				type="button"
				data-tile
				class={tile}
				disabled={entry.disabled}
				title={entry.disabled ? 'Needs a card grid' : undefined}
				onclick={() => done(entry.run)}
			>
				<Icon img={entry.icon} size={22} /><span class="line-clamp-2 max-w-full">{entry.name}</span>
			</button>
		{/each}
	</div>
{/snippet}

{#if kind === 'elements'}
	<div class="flex min-h-0 flex-1 flex-col gap-2">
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
				} else if (
					text &&
					usable.length &&
					(event.key === 'ArrowDown' || event.key === 'ArrowUp')
				) {
					event.preventDefault();
					active = (active + (event.key === 'ArrowDown' ? 1 : -1) + usable.length) % usable.length;
				} else if (!text && event.key === 'ArrowDown') {
					event.preventDefault();
					list?.querySelector<HTMLElement>('[data-tile]:not(:disabled)')?.focus();
				}
			}}
		/>
		{#if text}
			<ul
				role="listbox"
				aria-label="Results"
				class="-mx-1 grid min-h-0 flex-1 content-start gap-0.5 overflow-y-auto overscroll-contain px-1 sm:max-h-80"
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
			{#if groups.length > 1}
				<div class="-mx-1 flex [scrollbar-width:none] gap-0.5 overflow-x-auto px-1" data-no-swipe>
					{#each groups as group (group.name)}
						<Button
							variant="ghost"
							size="sm"
							class="h-7 shrink-0 px-2 text-xs text-base-600 dark:text-base-400"
							onclick={() => jump(group.name)}>{group.name}</Button
						>
					{/each}
				</div>
			{/if}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				bind:this={list}
				class="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-1 sm:max-h-[min(26rem,60dvh)]"
				onkeydown={tileKeys}
			>
				{#each groups as group (group.name)}
					<section data-group={group.name} aria-label={group.name} class="scroll-mt-0">
						<h3 class={heading}>{group.name}</h3>
						{@render tiles(
							false,
							group.entries.map((entry: ElementType) => ({
								key: entry.type,
								name: entry.meta.name,
								icon: entry.meta.icon,
								disabled: !fitting.includes(entry),
								run: () => void ed.addElement(entry)
							}))
						)}
					</section>
				{/each}
			</div>
		{/if}
	</div>
{:else if kind === 'sections'}
	<div class="grid gap-3">
		{#if ed.several}
			{#each [...new Set(sectionTypes.map((type) => type.group))] as name (name)}
				<section aria-label={name}>
					<h3 class={[heading, '!pt-0']}>{name}</h3>
					{@render tiles(
						true,
						sectionTypes
							.filter((type) => type.group === name)
							.map((type) => ({
								key: type.id,
								name: type.name,
								icon: type.icon,
								run: () => addSection(type.id)
							}))
					)}
				</section>
			{/each}
		{:else}
			<p class="text-[.8125rem] text-base-600 dark:text-base-400">
				This page is one block of elements. With several sections, each part gets its own layout:
				cards, a list of links, text, or your latest posts.
			</p>
			<Label>
				<Checkbox
					data-autofocus
					onchange={(event) => ed.setSeveral(event.currentTarget.checked)}
				/>Several sections
			</Label>
		{/if}
	</div>
{:else}
	<form
		class="flex gap-2"
		onsubmit={(event) => {
			event.preventDefault();
			done(() => ed.addPage(title));
		}}
	>
		<Input aria-label="Page title" placeholder="Page title" data-autofocus bind:value={title} />
		<Button type="submit" class="shrink-0">Add page</Button>
	</form>
{/if}
