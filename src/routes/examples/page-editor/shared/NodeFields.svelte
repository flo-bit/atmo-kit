<script lang="ts">
	// The settings of one card or section. The same fields sit in a popover, a sheet or an outline.
	import {
		Button,
		Icon,
		IconButton,
		Input,
		Label,
		Select,
		Textarea,
		ToggleGroup,
		ToggleGroupItem
	} from '#lib';
	import { ArrowDown, ArrowUp, Trash2 } from '@sketchyicons/svelte';
	import {
		cellOf,
		kindOf,
		listSource,
		sizes,
		type ListSource,
		type PageEditor,
		type PageNode
	} from './editor.svelte.js';

	let {
		ed,
		node,
		text = false,
		styled = false,
		fixed = false
	}: {
		ed: PageEditor;
		node: PageNode;
		/** Edit a text here, for where the page itself is not editable. */
		text?: boolean;
		/** Show size and colour right away instead of behind "Style". */
		styled?: boolean;
		/** The node stays where it is: no moving, no deleting. */
		fixed?: boolean;
	} = $props();

	const id = $props.id();
	let kind = $derived(kindOf(node));
	let where = $derived(ed.find(node.id));
	let parent = $derived(where?.parent);
	let inGrid = $derived(!!parent && kindOf(parent) === 'grid');
	let content = $derived(node.content ?? { $type: '' });
	let cell = $derived(cellOf(node, ed.bp));
	let canColour = $derived(['link', 'text', 'clock', 'countdown'].includes(kind));
	let hasStyle = $derived(!!parent && (inGrid || canColour));
	let style = $state(false);
	let picker = $state<HTMLInputElement>();
	const zones = [
		'Europe/Berlin',
		'Europe/London',
		'America/New_York',
		'America/Chicago',
		'Asia/Tokyo'
	];
	const row = 'grid gap-1.5';
</script>

<div class="grid gap-4">
	{#if kind === 'link' || kind === 'video'}
		<div class={row}>
			<Label for="{id}-uri">Address</Label>
			<Input
				id="{id}-uri"
				type="url"
				inputmode="url"
				placeholder="example.com"
				bind:value={() => content.uri ?? '', (value) => (content.uri = value)}
			/>
		</div>
		<div class={row}>
			<Label for="{id}-title">Title</Label>
			<Input
				id="{id}-title"
				bind:value={() => content.title ?? '', (value) => (content.title = value)}
			/>
		</div>
	{/if}
	{#if kind === 'link'}
		<ToggleGroup
			class="w-fit"
			aria-label="Show as"
			value={node.presentation?.$type.split('#')[1] ?? 'card'}
			onValueChange={(value) =>
				(node.presentation =
					value && value !== 'card' ? { $type: `page.atmo.presentation#${value}` } : undefined)}
		>
			<ToggleGroupItem value="card">Card</ToggleGroupItem>
			<ToggleGroupItem value="button">Button</ToggleGroupItem>
			<ToggleGroupItem value="icon">Icon</ToggleGroupItem>
		</ToggleGroup>
	{:else if kind === 'text' && text}
		<Textarea
			aria-label="Text"
			rows={5}
			bind:value={() => content.text ?? '', (value) => (content.text = value)}
			placeholder="Write something"
		/>
	{:else if kind === 'image'}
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
		<div class={row}>
			<Label for="{id}-alt">Description</Label>
			<Input
				id="{id}-alt"
				bind:value={() => content.alt ?? '', (value) => (content.alt = value)}
				placeholder="For people who can't see it"
			/>
		</div>
	{:else if kind === 'map'}
		<div class={row}>
			<Label for="{id}-place">Place</Label>
			<Input
				id="{id}-place"
				bind:value={() => content.name ?? '', (value) => (content.name = value)}
			/>
		</div>
	{:else if kind === 'clock'}
		<div class={row}>
			<Label for="{id}-zone">Time zone</Label>
			<Select
				id="{id}-zone"
				bind:value={() => content.timezone ?? '', (value) => (content.timezone = value)}
			>
				{#each zones as zone (zone)}<option value={zone}>{zone.replace('_', ' ')}</option>{/each}
			</Select>
		</div>
	{:else if kind === 'countdown'}
		<div class={row}>
			<Label for="{id}-date">Date</Label>
			<Input
				id="{id}-date"
				type="date"
				value={content.target?.slice(0, 10)}
				oninput={(event) =>
					event.currentTarget.value &&
					(content.target = `${event.currentTarget.value}T09:00:00.000Z`)}
			/>
		</div>
	{:else if kind === 'list'}
		<ToggleGroup
			class="w-fit"
			aria-label="Show"
			value={listSource(node)}
			onValueChange={(value) => value && ed.setSource(node, value as ListSource)}
		>
			<ToggleGroupItem value="posts">Posts</ToggleGroupItem>
			<ToggleGroupItem value="blog">Blog</ToggleGroupItem>
			<ToggleGroupItem value="events">Events</ToggleGroupItem>
		</ToggleGroup>
		<Select
			aria-label="How many"
			value={String(node.generatedChildren?.maxItems ?? 3)}
			onchange={(event) =>
				node.generatedChildren &&
				(node.generatedChildren.maxItems = Number(event.currentTarget.value))}
		>
			{#each [1, 3, 5] as count (count)}<option value={String(count)}
					>{count === 1 ? 'The latest' : `The latest ${count}`}</option
				>{/each}
		</Select>
	{:else if (kind === 'grid' || kind === 'links') && !parent}
		<ToggleGroup
			class="w-fit"
			aria-label="Layout"
			value={kind}
			onValueChange={(value) => value && ed.setLayout(node, value as 'grid' | 'links')}
		>
			<ToggleGroupItem value="grid">Grid</ToggleGroupItem>
			<ToggleGroupItem value="links">List</ToggleGroupItem>
		</ToggleGroup>
	{:else if kind === 'profile'}
		<div class={row}>
			<Label for="{id}-name">Name</Label>
			<Input id="{id}-name" bind:value={ed.profile.name} />
		</div>
		<div class={row}>
			<Label for="{id}-about">About you</Label>
			<Textarea id="{id}-about" rows={2} bind:value={ed.profile.description} />
		</div>
	{:else if kind === 'unknown'}
		<p class="text-[.8125rem] text-base-600 dark:text-base-400">
			Made in another app. It stays as it is.
		</p>
	{/if}

	{#if kind === 'clock' || kind === 'countdown' || (!parent && kind !== 'text' && kind !== 'profile')}
		<div class={row}>
			<Label for="{id}-label">{parent ? 'Label' : 'Heading'}</Label>
			<Input
				id="{id}-label"
				bind:value={() => node.label ?? '', (value) => (node.label = value || undefined)}
				placeholder="None"
			/>
		</div>
	{/if}
	{#if !parent && kind === 'text'}
		<ToggleGroup
			class="w-fit"
			aria-label="Width"
			value={node.style?.width === 'narrow' ? 'narrow' : 'wide'}
			onValueChange={(value) =>
				value && (node.style = { ...node.style, width: value === 'narrow' ? 'narrow' : undefined })}
		>
			<ToggleGroupItem value="narrow">Narrow</ToggleGroupItem>
			<ToggleGroupItem value="wide">Wide</ToggleGroupItem>
		</ToggleGroup>
	{/if}

	{#if hasStyle && (style || styled)}
		{#if inGrid}
			<div class="flex gap-2" role="group" aria-label="Size">
				{#each sizes as size (size.label)}
					{@const on = cell.width === size.width && cell.height === size.height}
					<button
						type="button"
						aria-label={size.label}
						title={size.label}
						aria-pressed={on}
						class="grid size-11 cursor-pointer place-items-center rounded-ui border border-base-300 text-base-500 hover:text-base-950 aria-pressed:border-accent-600 aria-pressed:text-accent-700 dark:border-base-800 dark:hover:text-base-50 dark:aria-pressed:border-accent-400 dark:aria-pressed:text-accent-300"
						onclick={() => ed.resize(node, size.width, size.height)}
					>
						<span
							class="rounded-[3px] bg-current"
							style:width="{size.width * 5}px"
							style:height="{size.height * 5}px"
						></span>
					</button>
				{/each}
			</div>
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
	{/if}

	<div class="-mx-1 -mb-1 flex items-center gap-1">
		{#if hasStyle && !styled}
			<Button variant="ghost" size="sm" aria-expanded={style} onclick={() => (style = !style)}
				>Style</Button
			>
		{/if}
		{#if where && !parent && kind !== 'profile' && !fixed}
			<IconButton
				size="sm"
				label="Move up"
				disabled={where.index === 0}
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
		{#if kind !== 'profile' && !fixed}
			<IconButton size="sm" label="Delete" class="red ml-auto" onclick={() => ed.remove(node.id)}
				><Icon img={Trash2} size={16} /></IconButton
			>
		{/if}
	</div>
</div>
