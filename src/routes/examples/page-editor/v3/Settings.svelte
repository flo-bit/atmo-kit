<script lang="ts">
	// The settings of one element or section: what is not text on the page. Elements bring their
	// fields with their type, so a type with many settings needs no code here. The same fields
	// sit in a popover, a sheet on touch, and the sidebar.
	import {
		Button,
		Checkbox,
		Icon,
		IconButton,
		Input,
		Label,
		Select,
		ToggleGroup,
		ToggleGroupItem
	} from '#lib';
	import { ArrowDown, ArrowUp, ChevronDown, Trash2 } from '@sketchyicons/svelte';
	import { kindOf, listSource, type ListSource, type PageNode } from '../shared/editor.svelte.js';
	import type { Editor } from './editor.svelte.js';
	import type { Field } from './registry.js';

	let {
		ed,
		node,
		fixed = false
	}: {
		ed: Editor;
		node: PageNode;
		/** The node stays where it is: no moving, no deleting. */
		fixed?: boolean;
	} = $props();

	const id = $props.id();
	let kind = $derived(kindOf(node));
	let where = $derived(ed.find(node.id));
	let isSection = $derived(!where?.parent);
	let entry = $derived(isSection ? undefined : ed.typeOf(node));
	let content = $derived(node.content ?? { $type: '' });
	let fields = $derived(entry?.fields ?? []);
	let extra = $derived(fields.filter((field) => field.more));
	let more = $state(false);
	let canColour = $derived(
		!!entry && ['link', 'text', 'clock', 'countdown', 'stub'].includes(entry.view)
	);
	let picker = $state<HTMLInputElement>();
	const get = (key: string) => String(content[key] ?? '');
	const set = (key: string, value: unknown) => (content[key] = value);
	const row = 'grid gap-1.5';
</script>

{#snippet control(field: Field)}
	{@const name = `${id}-${field.key}`}
	{#if field.kind === 'toggle'}
		<Label>
			<Checkbox
				checked={!!content[field.key]}
				onchange={(event) => set(field.key, event.currentTarget.checked)}
			/>{field.label}
		</Label>
	{:else if field.kind === 'choice'}
		<div class={row}>
			<span class="text-[.8125rem] font-medium">{field.label}</span>
			<ToggleGroup
				class="w-fit"
				aria-label={field.label}
				value={get(field.key) || field.options?.[0][0]}
				onValueChange={(value) => value && set(field.key, value)}
			>
				{#each field.options ?? [] as [value, label] (value)}
					<ToggleGroupItem {value}>{label}</ToggleGroupItem>
				{/each}
			</ToggleGroup>
		</div>
	{:else}
		<div class={row}>
			<Label for={name}>{field.label}</Label>
			{#if field.kind === 'select'}
				<Select
					id={name}
					value={get(field.key) || field.options?.[0][0]}
					onchange={(event) => set(field.key, event.currentTarget.value)}
				>
					{#each field.options ?? [] as [value, label] (value)}
						<option {value}>{label}</option>
					{/each}
				</Select>
			{:else if field.kind === 'date'}
				<Input
					id={name}
					type="date"
					value={get(field.key).slice(0, 10)}
					oninput={(event) =>
						event.currentTarget.value &&
						set(field.key, `${event.currentTarget.value}T09:00:00.000Z`)}
				/>
			{:else}
				<Input
					id={name}
					type={field.kind === 'url' ? 'url' : field.kind === 'number' ? 'number' : 'text'}
					inputmode={field.kind === 'url' ? 'url' : undefined}
					autocomplete="off"
					autocapitalize="off"
					placeholder={field.placeholder}
					data-autofocus={field.required && !content[field.key] ? '' : undefined}
					value={get(field.key)}
					oninput={(event) => set(field.key, event.currentTarget.value)}
				/>
			{/if}
		</div>
	{/if}
{/snippet}

<div class="grid gap-4">
	{#if isSection}
		{#if kind === 'grid' || kind === 'links'}
			<ToggleGroup
				class="w-fit"
				aria-label="Layout"
				value={kind}
				onValueChange={(value) => value && ed.setLayout(node, value as 'grid' | 'links')}
			>
				<ToggleGroupItem value="grid">Grid</ToggleGroupItem>
				<ToggleGroupItem value="links">List</ToggleGroupItem>
			</ToggleGroup>
		{:else if kind === 'list'}
			<div class={row}>
				<Label for="{id}-source">Shows</Label>
				<Select
					id="{id}-source"
					value={listSource(node)}
					onchange={(event) => ed.setSource(node, event.currentTarget.value as ListSource)}
				>
					{#each ed.listSources as source (source.id)}
						<option value={source.id}>{source.name}</option>
					{/each}
				</Select>
			</div>
			<Select
				aria-label="How many"
				value={String(node.generatedChildren?.maxItems ?? 3)}
				onchange={(event) =>
					node.generatedChildren &&
					(node.generatedChildren.maxItems = Number(event.currentTarget.value))}
			>
				{#each [1, 3, 5, 10] as count (count)}<option value={String(count)}
						>{count === 1 ? 'The latest' : `The latest ${count}`}</option
					>{/each}
			</Select>
		{:else if kind === 'text'}
			<ToggleGroup
				class="w-fit"
				aria-label="Width"
				value={node.style?.width === 'narrow' ? 'narrow' : 'wide'}
				onValueChange={(value) =>
					value &&
					(node.style = { ...node.style, width: value === 'narrow' ? 'narrow' : undefined })}
			>
				<ToggleGroupItem value="narrow">Narrow</ToggleGroupItem>
				<ToggleGroupItem value="wide">Wide</ToggleGroupItem>
			</ToggleGroup>
		{:else}
			<p class="text-[.8125rem] text-base-600 dark:text-base-400">
				Made in another app. It stays as it is.
			</p>
		{/if}
	{:else if entry}
		{#if entry.view === 'image'}
			<input
				bind:this={picker}
				type="file"
				accept="image/*"
				hidden
				onchange={(event) => {
					const file = event.currentTarget.files?.[0];
					if (file) ed.uploads[node.id] = URL.createObjectURL(file);
				}}
			/>
			<Button variant="secondary" onclick={() => picker?.click()}>Choose a picture</Button>
		{/if}
		{#each fields.filter((field) => !field.more) as field (field.key)}
			{@render control(field)}
		{/each}
		{#if more}
			{#each extra as field (field.key)}{@render control(field)}{/each}
		{/if}
		{#if canColour}
			<ToggleGroup
				class="w-fit"
				aria-label="Colour"
				value={node.style?.surface === 'accent' ? 'accent' : 'plain'}
				onValueChange={(value) =>
					value &&
					(node.style = { ...node.style, surface: value === 'accent' ? 'accent' : undefined })}
			>
				<ToggleGroupItem value="plain">Plain</ToggleGroupItem>
				<ToggleGroupItem value="accent">Accent</ToggleGroupItem>
			</ToggleGroup>
		{/if}
	{:else}
		<p class="text-[.8125rem] text-base-600 dark:text-base-400">
			Made in another app. It stays as it is.
		</p>
	{/if}

	{#if extra.length || !fixed}
		<div class="-mx-1 -mb-1 flex min-h-8 items-center gap-1">
			{#if extra.length}
				<Button variant="ghost" size="sm" aria-expanded={more} onclick={() => (more = !more)}
					>{more ? 'Less' : 'More'}<Icon
						img={ChevronDown}
						size={14}
						class={more ? 'rotate-180' : ''}
					/></Button
				>
			{/if}
			{#if where && isSection && !fixed}
				<IconButton
					size="sm"
					label="Move up"
					disabled={ed.content.indexOf(node) === 0}
					onclick={() => ed.move(where.list, where.index, where.index - 1)}
					><Icon img={ArrowUp} size={16} /></IconButton
				>
				<IconButton
					size="sm"
					label="Move down"
					disabled={where.index === where.list.length - 1}
					onclick={() => ed.move(where.list, where.index, where.index + 1)}
					><Icon img={ArrowDown} size={16} /></IconButton
				>
			{/if}
			{#if !fixed}
				<IconButton size="sm" label="Delete" class="red ml-auto" onclick={() => ed.remove(node.id)}
					><Icon img={Trash2} size={16} /></IconButton
				>
			{/if}
		</div>
	{/if}
</div>
