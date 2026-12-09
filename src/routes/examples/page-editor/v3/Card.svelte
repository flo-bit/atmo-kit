<script lang="ts">
	// What an element shows on the page. Every text on it is edited in place; the rest of its
	// settings are in its popover. Most views are stand-ins for the real card views.
	import { Icon } from '#lib';
	import { Image, MapPin, Play } from '@sketchyicons/svelte';
	import { host, type PageNode } from '../shared/editor.svelte.js';
	import type { Editor } from './editor.svelte.js';
	import Inline from './Inline.svelte';
	import type { ElementType } from './registry.js';

	let {
		ed,
		node,
		entry,
		row = false,
		selected = false,
		touch = false
	}: {
		ed: Editor;
		node: PageNode;
		entry: ElementType;
		/** One row of a list layout instead of a cell of a grid. */
		row?: boolean;
		selected?: boolean;
		touch?: boolean;
	} = $props();

	let content = $derived(node.content ?? { $type: '' });
	const get = (key: string) => String(content[key] ?? '');
	// On touch the first tap selects the card; text is edited with the next one.
	let armed = $derived(!touch || selected);
	const onedit = () => ed.select(node.id, false);
	let surface = $derived(node.style?.surface);
	let missing = $derived(entry.fields.find((field) => field.required && !content[field.key]));
	let count = $derived(Math.min(Number(content.count ?? 3), row ? 3 : 5));
	const now = new Date();
	let time = $derived.by(() => {
		try {
			return now.toLocaleTimeString('en', {
				timeZone: get('timezone'),
				hour: '2-digit',
				minute: '2-digit',
				hour12: false
			});
		} catch {
			return '';
		}
	});
	let days = $derived(
		Math.max(0, Math.ceil((new Date(get('target') || 0).getTime() - now.getTime()) / 86400000))
	);
	const fill = 'pe-card relative size-full overflow-hidden';
	const prose =
		'text-sm leading-relaxed [&_h1]:pe-heading [&_h2]:pe-heading [&_h3]:pe-heading [&_h1]:text-2xl [&_h2]:text-xl [&_h3]:text-base [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold';
</script>

{#snippet text(key: string, label: string, className: string, quiet = false, multiline = false)}
	<Inline
		bind:value={() => get(key), (value) => (content[key] = value)}
		{label}
		placeholder={label}
		{armed}
		{quiet}
		reveal={selected}
		{multiline}
		{onedit}
		class={className}
	/>
{/snippet}
{#snippet caption(className: string)}
	<Inline
		bind:value={() => node.label ?? '', (value) => (node.label = value || undefined)}
		label="Label"
		placeholder="Label"
		{armed}
		quiet
		reveal={selected}
		{onedit}
		class={className}
	/>
{/snippet}

{#if entry.view === 'link'}
	<div
		data-surface={surface}
		class={[fill, 'flex gap-3 p-4', row ? 'items-center' : 'flex-col justify-between']}
	>
		<span class="pe-inset grid size-9 shrink-0 place-items-center text-sm font-semibold uppercase"
			>{(host(get('uri')) || get('title') || '?')[0]}</span
		>
		<div class="grid min-w-0 gap-0.5">
			{@render text('title', 'Title', 'text-sm font-semibold')}
			{@render text('description', 'Description', 'text-xs opacity-80', true, true)}
			<span class="truncate text-xs opacity-60">{host(get('uri')) || 'No address yet'}</span>
		</div>
	</div>
{:else if entry.view === 'button'}
	<div
		class={[
			'pe-button grid place-items-center px-4 text-center text-sm font-semibold',
			row ? 'min-h-12 py-3' : 'size-full'
		]}
	>
		{@render text('title', 'Button label', 'max-w-full')}
	</div>
{:else if entry.view === 'text'}
	<div data-surface={surface} class={[fill, 'p-4', !row && 'overflow-y-auto']}>
		<Inline
			bind:value={() => get('text'), (value) => (content.text = value)}
			label="Text"
			placeholder="Write something"
			markdown
			{armed}
			{onedit}
			class={prose}
		/>
	</div>
{:else if entry.view === 'heading'}
	<div class={['flex size-full items-end', row ? 'pt-4' : 'px-1 pb-1']}>
		{@render text(
			'text',
			'Heading',
			['pe-heading w-full font-bold', content.fluid ? 'text-5xl tracking-tight' : 'text-2xl'].join(
				' '
			)
		)}
	</div>
{:else if entry.view === 'image'}
	<div class={[fill, row && 'aspect-video']}>
		{#if ed.imageOf(node)}
			<img src={ed.imageOf(node)} alt={get('alt')} class="size-full object-cover" />
		{:else}
			<span class="grid size-full place-items-center opacity-40"><Icon img={Image} /></span>
		{/if}
		<div class="absolute bottom-2 left-2 max-w-[calc(100%-1rem)]">
			{@render caption('pe-inset px-2 py-1 text-xs font-medium')}
		</div>
	</div>
{:else if entry.view === 'map'}
	<div class={[fill, 'pe-map grid place-items-center', row && 'aspect-video']}>
		{#if content.marker !== false}
			<Icon img={MapPin} size={28} class="text-accent-600 dark:text-accent-400" />
		{/if}
		<div class="absolute bottom-2 left-2 max-w-[calc(100%-1rem)]">
			{@render text('name', 'Place name', 'pe-inset px-2 py-1 text-xs font-medium', true)}
		</div>
	</div>
{:else if entry.view === 'embed'}
	<div class={[fill, 'grid place-items-center !bg-base-950 text-base-50', row && 'aspect-video']}>
		<Icon img={Play} size={28} />
		<span class="absolute top-2 left-3 text-xs opacity-60">{entry.meta.name}</span>
		<div class="absolute right-3 bottom-2 left-3">
			{@render text('title', 'Title', 'text-xs', true)}
		</div>
	</div>
{:else if entry.view === 'clock' || entry.view === 'countdown'}
	<div
		data-surface={surface}
		class={[fill, 'flex flex-col items-center justify-center p-3', row && 'min-h-20']}
	>
		<span class="pe-heading text-2xl font-semibold tabular-nums"
			>{entry.view === 'clock' ? time : `${days} days`}</span
		>
		{#if node.label || selected}
			{@render caption('max-w-full text-xs opacity-60')}
		{:else if entry.view === 'clock'}
			<span class="truncate text-xs opacity-60"
				>{get('timezone').split('/')[1]?.replace('_', ' ')}</span
			>
		{/if}
	</div>
{:else}
	<div data-surface={surface} class={[fill, 'flex flex-col gap-2 p-4']}>
		<div class="flex min-w-0 items-center gap-2">
			<Icon img={entry.meta.icon} size={18} class="shrink-0 opacity-70" />
			{#if entry.title}
				<Inline
					bind:value={() => node.label ?? '', (value) => (node.label = value || undefined)}
					label="Title"
					placeholder={entry.title}
					{armed}
					{onedit}
					class="text-sm font-semibold"
				/>
			{:else}
				<span class="truncate text-sm font-semibold">{entry.meta.name}</span>
			{/if}
		</div>
		{#if missing}
			<p class="text-xs opacity-60">Add {missing.label.toLowerCase()}</p>
		{:else}
			{#if entry.summary && get(entry.summary)}
				<p class="truncate text-xs opacity-60">{get(entry.summary)}</p>
			{/if}
			{#if entry.type === 'githubContributors'}
				<div class={['flex gap-1.5', content.layout !== 'row' && 'flex-wrap']}>
					{#each { length: Number(content.count ?? 10) }, index (index)}
						<span class="flex shrink-0 items-center gap-1.5 text-xs">
							<span class="pe-inset size-7 !rounded-full"></span>
							{#if content.names}<span class="opacity-70">dev{index + 1}</span>{/if}
						</span>
					{/each}
				</div>
			{:else if entry.rows && !row}
				<ul class="grid min-h-0 gap-1.5 overflow-hidden">
					{#each { length: count }, index (index)}
						<li class="pe-inset flex items-center gap-2 p-2">
							{#if content.images}<span class="size-8 shrink-0 rounded-md bg-current opacity-15"
								></span>{/if}
							<span class="grid flex-1 gap-1">
								<span class="h-2 rounded-full bg-current opacity-25" style:width="{70 - index * 9}%"
								></span>
								{#if content.layout !== 'compact'}
									<span class="h-1.5 w-1/3 rounded-full bg-current opacity-15"></span>
								{/if}
							</span>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
	</div>
{/if}
