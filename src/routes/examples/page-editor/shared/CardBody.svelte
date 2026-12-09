<script lang="ts">
	// What a card shows. `row` is its shape in a column of links, otherwise it fills a grid cell.
	import { Avatar, Icon, RichText, RichTextEditor } from '#lib';
	import { parseRichText } from '#lib/richtext.js';
	import { Image, MapPin, Play, Puzzle } from '@sketchyicons/svelte';
	import { host, kindOf, titleOf, type PageEditor, type PageNode } from './editor.svelte.js';
	import Self from './CardBody.svelte';
	import ListPreview from './ListPreview.svelte';

	let {
		ed,
		node,
		row = false,
		editing = false
	}: { ed: PageEditor; node: PageNode; row?: boolean; editing?: boolean } = $props();

	let kind = $derived(kindOf(node));
	let content = $derived(node.content ?? { $type: '' });
	let look = $derived(node.presentation?.$type.split('#')[1]);
	let title = $derived(titleOf(node));
	const now = new Date();
	let time = $derived.by(() => {
		try {
			return now.toLocaleTimeString('en', {
				timeZone: content.timezone,
				hour: '2-digit',
				minute: '2-digit',
				hour12: false
			});
		} catch {
			return '';
		}
	});
	let days = $derived(
		Math.max(0, Math.ceil((new Date(content.target ?? 0).getTime() - now.getTime()) / 86400000))
	);
	const prose =
		'text-sm leading-relaxed [&_h1]:pe-heading [&_h2]:pe-heading [&_h3]:pe-heading [&_h1]:text-2xl [&_h2]:text-xl [&_h3]:text-base [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold';
	const fill = 'pe-card relative size-full overflow-hidden';
</script>

{#if kind === 'link' && look === 'button'}
	<div
		class={[
			'pe-button grid place-items-center px-4 text-center text-sm font-semibold',
			row ? 'min-h-12 py-3' : 'size-full'
		]}
	>
		{title || 'Link'}
	</div>
{:else if kind === 'link' && look === 'icon'}
	<div
		class={[
			'pe-card grid place-items-center text-sm font-semibold uppercase',
			row ? 'size-11 !rounded-full' : 'size-full'
		]}
		{title}
	>
		{(node.presentation?.platform ?? title).slice(0, 2)}
	</div>
{:else if kind === 'link'}
	<div
		data-surface={node.style?.surface}
		class={[fill, 'flex gap-3 p-4', row ? 'items-center' : 'flex-col justify-between']}
	>
		<span class="pe-inset grid size-9 shrink-0 place-items-center text-sm font-semibold uppercase"
			>{(host(content.uri) || title || '?')[0]}</span
		>
		<span class="min-w-0">
			<span class="block truncate text-sm font-semibold">{title || 'New link'}</span>
			<span class="block truncate text-xs opacity-60"
				>{content.description || host(content.uri) || 'Add an address'}</span
			>
		</span>
	</div>
{:else if kind === 'text'}
	<div data-surface={node.style?.surface} class={[fill, 'p-4', !row && 'overflow-y-auto']}>
		{#if editing}
			<RichTextEditor
				bind:value={content.text}
				markdown
				label="Text"
				placeholder="Write something"
				class={prose}
			/>
		{:else if content.text}
			<RichText content={parseRichText(content.text, { markdown: true })} class={prose} />
		{:else}
			<p class="text-sm opacity-50">Write something</p>
		{/if}
	</div>
{:else if kind === 'image'}
	<div class={[fill, row && 'aspect-video']}>
		{#if ed.imageOf(node)}
			<img src={ed.imageOf(node)} alt={content.alt} class="size-full object-cover" />
		{:else}
			<span class="grid size-full place-items-center opacity-40"><Icon img={Image} /></span>
		{/if}
	</div>
{:else if kind === 'map'}
	<div class={[fill, 'pe-map grid place-items-center', row && 'aspect-video']}>
		<Icon img={MapPin} size={28} class="text-accent-600 dark:text-accent-400" />
		<span class="pe-inset absolute bottom-2 left-2 px-2 py-1 text-xs font-medium"
			>{content.name}</span
		>
	</div>
{:else if kind === 'video'}
	<div class={[fill, 'grid place-items-center !bg-base-950 text-base-50', row && 'aspect-video']}>
		<Icon img={Play} size={28} />
		<span class="absolute bottom-2 left-3 text-xs">{title}</span>
	</div>
{:else if kind === 'clock' || kind === 'countdown'}
	<div
		data-surface={node.style?.surface}
		class={[fill, 'flex flex-col items-center justify-center p-3', row && 'min-h-20']}
	>
		<span class="pe-heading text-2xl font-semibold tabular-nums"
			>{kind === 'clock' ? time : `${days} days`}</span
		>
		<span class="truncate text-xs opacity-60"
			>{node.label || content.timezone?.split('/')[1]?.replace('_', ' ')}</span
		>
	</div>
{:else if kind === 'post'}
	<div class={[fill, 'flex gap-3 p-4 text-sm']}>
		<Avatar name={ed.profile.name} src={ed.profile.avatar} size={32} />
		<div class="min-w-0">
			<p class="font-medium">{ed.profile.name}</p>
			<p class="mt-0.5 opacity-80">{ed.post}</p>
		</div>
	</div>
{:else if kind === 'list'}
	<div class={[fill, 'overflow-y-auto p-3 [&_.pe-card]:shadow-none']}>
		<p class="px-1 pb-2 text-xs font-medium opacity-60">{title}</p>
		<ListPreview {ed} {node} />
	</div>
{:else if kind === 'links'}
	<div class="flex flex-wrap justify-center gap-2 py-1">
		{#each node.children ?? [] as child (child.id)}<Self {ed} node={child} row />{/each}
	</div>
{:else}
	<div
		class={[
			'flex size-full items-center gap-3 border border-dashed border-base-300 p-4 text-sm dark:border-base-700',
			!row && 'flex-col justify-center text-center'
		]}
		style:border-radius="var(--pe-radius)"
	>
		<Icon img={Puzzle} class="shrink-0 opacity-50" />
		<span class="min-w-0 opacity-70">{title}</span>
	</div>
{/if}
