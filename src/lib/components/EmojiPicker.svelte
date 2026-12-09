<script lang="ts" module>
	import {
		Apple,
		Car,
		Flag,
		Hand,
		Heart,
		Lightbulb,
		PawPrint,
		Smile,
		Volleyball,
		type IconNode
	} from '@sketchyicons/svelte';

	export type EmojiPickerProps = {
		/** The chosen emoji, with the viewer's skin tone applied. */
		onselect: (emoji: string) => void;
		class?: string;
	};

	// `emoji-picker-element`'s groups, by id. Its own row of emoji tabs is hidden; this row drives it.
	const categories: { id: number; label: string; icon: IconNode }[] = [
		{ id: 0, label: 'Smileys and emoticons', icon: Smile },
		{ id: 1, label: 'People and body', icon: Hand },
		{ id: 3, label: 'Animals and nature', icon: PawPrint },
		{ id: 4, label: 'Food and drink', icon: Apple },
		{ id: 5, label: 'Travel and places', icon: Car },
		{ id: 6, label: 'Activities', icon: Volleyball },
		{ id: 7, label: 'Objects', icon: Lightbulb },
		{ id: 8, label: 'Symbols', icon: Heart },
		{ id: 9, label: 'Flags', icon: Flag }
	];
</script>

<script lang="ts">
	import Icon from './Icon.svelte';
	import { loaded, neighbour, rove, style } from './emoji-picker.js';
	import { cn } from '../utils.js';
	import { muted } from '../styles.js';

	let { onselect, class: className }: EmojiPickerProps = $props();

	// The picker and its emoji data are only fetched when a picker is first shown.
	let ready = $state(loaded.done);
	let failed = $state(false);
	let picker = $state<HTMLElement>();
	let active = $state<number | undefined>(0);
	let focused = $state(0);
	$effect(() => {
		if (ready) return;
		let current = true;
		import('emoji-picker-element').then(
			() => {
				loaded.done = true;
				if (current) ready = true;
			},
			() => {
				if (current) failed = true;
			}
		);
		return () => (current = false);
	});

	function attach(node: HTMLElement) {
		picker = node;
		const root = node.shadowRoot;
		if (!root) return;
		style(root);
		const pick = (event: Event) => {
			const detail = (event as CustomEvent<{ unicode?: string }>).detail;
			if (detail.unicode) onselect(detail.unicode);
		};
		// The grid and the favourites are one Tab stop each (roving tabindex); arrow keys move
		// within them, up and down between rows. The picker itself makes every emoji a Tab stop.
		const roving = rove(root);
		const keydown = (event: KeyboardEvent) => {
			const from = root.activeElement;
			if (
				!(from instanceof HTMLElement) ||
				!from.matches('.tabpanel button.emoji, .favorites button.emoji')
			)
				return;
			if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key))
				return;
			const to = neighbour(from, event.key);
			event.preventDefault();
			if (!to) return;
			to.focus();
			to.scrollIntoView({ block: 'nearest' });
		};
		// Follows the picker's own (hidden) tabs: they change when a category is shown and when
		// a search starts or is cleared (none is selected while searching). Local values only:
		// reading `active` here would make this attachment re-run on every change.
		const nav = root.querySelector('.nav') ?? root;
		const sync = () => {
			const tab = nav.querySelector<HTMLElement>('.nav-button[aria-selected="true"]');
			const id = tab ? Number(tab.dataset.groupId) : undefined;
			active = id;
			const index = categories.findIndex((category) => category.id === id);
			if (index !== -1) focused = index;
		};
		const observer = new MutationObserver(sync);
		observer.observe(nav, { subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
		sync();
		node.addEventListener('emoji-click', pick);
		node.addEventListener('keydown', keydown);
		return () => {
			observer.disconnect();
			roving();
			node.removeEventListener('emoji-click', pick);
			node.removeEventListener('keydown', keydown);
		};
	}

	function show(id: number) {
		picker?.shadowRoot?.querySelector<HTMLElement>(`.nav-button[data-group-id="${id}"]`)?.click();
	}

	// A tab row: one stop for Tab, arrows (wrapping), Home and End between tabs.
	function navigate(event: KeyboardEvent) {
		const last = categories.length - 1;
		const steps: Record<string, number> = {
			ArrowRight: focused === last ? 0 : focused + 1,
			ArrowLeft: focused === 0 ? last : focused - 1,
			Home: 0,
			End: last
		};
		const next = steps[event.key];
		if (next === undefined) return;
		event.preventDefault();
		focused = next;
		(event.currentTarget as HTMLElement)
			.querySelectorAll<HTMLButtonElement>('[role="tab"]')
			[next]?.focus();
	}
</script>

<div
	class={cn(
		'flex h-[23rem] w-[21rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[inherit] bg-base-50 text-base-950 dark:bg-base-900 dark:text-base-50',
		className
	)}
	data-slot="emoji-picker"
>
	{#if ready}
		<emoji-picker
			{@attach attach}
			class="emoji scheme-light [--background:var(--base-50)] [--border-color:var(--base-300)] [--button-active-background:var(--base-200)] [--button-hover-background:color-mix(in_srgb,var(--base-100)_75%,var(--base-200))] [--category-font-color:var(--base-600)] [--input-font-color:var(--base-950)] [--input-placeholder-color:var(--base-600)] [--kit-input-border-hover:var(--base-400)] [--kit-input-border:var(--base-300)] [--kit-input-shadow:inset_0_2px_4px_color-mix(in_srgb,var(--base-950)_8%,transparent)] [--kit-recess:color-mix(in_srgb,var(--base-100)_75%,var(--base-200))] [--kit-scrollbar:var(--base-300)] [--kit-shadow:0_8px_24px_color-mix(in_srgb,var(--base-950)_14%,transparent)] [--outline-color:var(--accent-700)] dark:scheme-dark dark:[--background:var(--base-900)] dark:[--border-color:color-mix(in_srgb,var(--base-800)_80%,var(--base-950))] dark:[--button-active-background:var(--base-975)] dark:[--button-hover-background:var(--base-950)] dark:[--category-font-color:var(--base-400)] dark:[--input-font-color:var(--base-50)] dark:[--input-placeholder-color:var(--base-400)] dark:[--kit-input-border-hover:var(--base-700)] dark:[--kit-input-border:var(--base-800)] dark:[--kit-input-shadow:inset_0_2px_4px_#0006] dark:[--kit-recess:var(--base-975)] dark:[--kit-scrollbar:var(--base-700)] dark:[--kit-shadow:0_8px_24px_#0008] dark:[--outline-color:var(--accent-300)]"
		></emoji-picker>
	{:else if failed}
		<div class="grid min-h-0 flex-1 place-items-center text-sm {muted}" role="alert">
			Emoji could not be loaded.
		</div>
	{:else}
		<div class="grid min-h-0 flex-1 place-items-center text-sm {muted}" role="status">Loading…</div>
	{/if}
	<div
		role="tablist"
		tabindex="-1"
		aria-label="Categories"
		class="flex shrink-0 justify-between border-t border-base-300 px-1.5 py-1 dark:border-[color-mix(in_srgb,var(--base-800)_80%,var(--base-950))]"
		onkeydown={navigate}
	>
		{#each categories as category, index (category.id)}
			{@const selected = ready && active === category.id}
			<button
				type="button"
				role="tab"
				aria-label={category.label}
				title={category.label}
				aria-selected={selected}
				tabindex={index === focused ? 0 : -1}
				disabled={!ready}
				class={cn(
					'relative grid size-8.5 cursor-pointer place-items-center rounded-ui transition-colors duration-(--atmo-duration) motion-reduce:transition-none',
					'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-700 dark:focus-visible:outline-accent-300',
					'disabled:cursor-default disabled:opacity-45',
					selected
						? 'text-accent-700 dark:text-accent-300'
						: 'text-base-600 hover:bg-[color-mix(in_srgb,var(--base-100)_75%,var(--base-200))] hover:text-base-950 dark:text-base-400 dark:hover:bg-base-950 dark:hover:text-base-50'
				)}
				onclick={() => {
					focused = index;
					show(category.id);
				}}
			>
				<Icon img={category.icon} size={18} />
				{#if selected}<span
						class="absolute inset-x-2 -top-1 h-0.5 rounded-full bg-accent-500"
						aria-hidden="true"
					></span>{/if}
			</button>
		{/each}
	</div>
</div>

<style>
	.emoji {
		--border-size: 0;
		--indicator-color: var(--accent-500);
		--num-columns: 8;
		--emoji-size: 1.35rem;
		--emoji-padding: 0.45rem;
		--input-border-radius: var(--atmo-radius-control);
		display: flex;
		width: 100%;
		min-height: 0;
		flex: 1;
	}
</style>
