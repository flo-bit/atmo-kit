<script lang="ts">
	// One section of the page, as the page shows it, editable in place.
	import { Avatar, Icon, InlineEditor, RichText, RichTextEditor } from '#lib';
	import { Plus } from '@sketchyicons/svelte';
	import { parseRichText } from '#lib/richtext.js';
	import { kindOf, type PageEditor, type PageNode } from './editor.svelte.js';
	import CardBody from './CardBody.svelte';
	import Grid from './Grid.svelte';
	import Links from './Links.svelte';
	import ListPreview from './ListPreview.svelte';

	let {
		ed,
		node,
		free = true,
		editable = true,
		onadd
	}: {
		ed: PageEditor;
		node: PageNode;
		free?: boolean;
		editable?: boolean;
		/** Asked for by an empty cards section. */
		onadd?: (section: PageNode) => void;
	} = $props();

	let kind = $derived(kindOf(node));
	const prose =
		'leading-relaxed [&_h1]:pe-heading [&_h2]:pe-heading [&_h3]:pe-heading [&_h1]:text-3xl [&_h2]:text-2xl [&_h3]:text-lg [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold';
</script>

<div class="min-w-0">
	{#if node.label && kind !== 'profile'}
		<h2 class="pe-heading mb-3 text-lg font-semibold">{node.label}</h2>
	{/if}
	{#if kind === 'profile'}
		<div class="flex flex-col items-center gap-3 text-center">
			<Avatar name={ed.profile.name} src={ed.profile.avatar} size={88} />
			{#if editable}
				<InlineEditor
					bind:value={ed.profile.name}
					label="Name"
					placeholder="Your name"
					singleLine
					class="pe-heading text-2xl font-bold"
				/>
				<InlineEditor
					bind:value={ed.profile.description}
					label="About you"
					placeholder="A line about you"
					class="max-w-md text-sm opacity-70"
				/>
			{:else}
				<p class="pe-heading text-2xl font-bold">{ed.profile.name}</p>
				<p class="max-w-md text-sm opacity-70">{ed.profile.description}</p>
			{/if}
		</div>
	{:else if (kind === 'grid' || kind === 'links') && !node.children?.length}
		{#if onadd}
			<button
				type="button"
				class="flex min-h-20 w-full cursor-pointer items-center justify-center gap-2 border border-dashed border-base-300 text-sm opacity-70 hover:opacity-100 dark:border-base-700"
				style:border-radius="var(--pe-radius)"
				onclick={(event) => {
					event.stopPropagation();
					onadd(node);
				}}><Icon img={Plus} size={16} />Add a card</button
			>
		{/if}
	{:else if kind === 'grid'}
		<Grid {ed} section={node} {free} {editable} />
	{:else if kind === 'links'}
		<Links {ed} section={node} {editable} />
	{:else if kind === 'list'}
		<ListPreview {ed} {node} />
	{:else if kind === 'text' && node.content}
		{#if editable}
			<RichTextEditor
				bind:value={node.content.text}
				markdown
				label="Text"
				placeholder="Write something"
				class={prose}
			/>
		{:else}
			<RichText
				content={parseRichText(node.content.text ?? '', { markdown: true })}
				class={prose}
			/>
		{/if}
	{:else}
		<CardBody {ed} {node} row />
	{/if}
</div>
