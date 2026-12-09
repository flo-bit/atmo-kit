<script lang="ts">
	import {
		Button,
		Checkbox,
		InlineEditor,
		RichTextEditor,
		Input,
		Label,
		Popover,
		Menu,
		MenuItem,
		MenuSeparator,
		EmojiPicker,
		Icon,
		IconButton,
		PostComposer,
		PostComposerDialog,
		CharRing,
		Select,
		Textarea,
		ToggleGroup,
		ToggleGroupItem
	} from '#lib';
	import { Ellipsis, EyeOff, Pencil, SmilePlus, Trash2 } from '@sketchyicons/svelte';
	import { searchActors } from '../components/examples.js';
	let { name, compact = false }: { name: string; compact?: boolean } = $props();
	let value = $state('A small corner of the web'),
		checked = $state(true),
		choice = $state('all'),
		open = $state(false),
		status = $state(''),
		reaction = $state('');
	const description =
		'## A small gathering\n\nBring **snacks** and a *friend*.\n\nhttps://www.youtube.com/watch?v=M7lc1UVf-VE';
</script>

{#if name === 'Input'}
	<div class="w-full max-w-sm space-y-4">
		<div>
			<Label for="gallery-input">Display name</Label><Input
				id="gallery-input"
				bind:value
				class="mt-2"
			/>
		</div>
		{#if !compact}<Input aria-label="Disabled input" value="Unavailable" disabled /><Input
				aria-label="Invalid input"
				value="not a handle"
				aria-invalid="true"
			/>{/if}
	</div>
{:else if name === 'Textarea'}
	<div class="w-full max-w-sm">
		<Label for="gallery-textarea">About you</Label><Textarea
			id="gallery-textarea"
			bind:value
			rows={3}
			class="mt-2"
		/>
	</div>
{:else if name === 'Select'}
	<div class="w-full max-w-sm">
		<Label for="gallery-select">Visibility</Label><Select
			id="gallery-select"
			bind:value={choice}
			class="mt-2"
			><option value="all">Everyone</option><option value="friends">Friends</option><option
				value="private">Only me</option
			></Select
		>
	</div>
{:else if name === 'Checkbox'}
	<div class="grid justify-items-start gap-4">
		<Label><Checkbox bind:checked />Notify me about replies</Label>{#if !compact}<Label
				><Checkbox disabled />Unavailable option</Label
			>{/if}
	</div>
{:else if name === 'Label'}
	<div class="w-full max-w-sm">
		<Label for="label-example"
			>Event name <span class="text-base-600 dark:text-base-400">(required)</span></Label
		><Input id="label-example" placeholder="Give it a name" class="mt-2" />
	</div>
{:else if name === 'ToggleGroup' || name === 'ToggleGroupItem'}
	<ToggleGroup aria-label="Filter events" bind:value={choice}
		><ToggleGroupItem value="all">All</ToggleGroupItem><ToggleGroupItem value="going"
			>Going</ToggleGroupItem
		><ToggleGroupItem value="saved">Saved</ToggleGroupItem><ToggleGroupItem value="drafts" disabled
			>Drafts</ToggleGroupItem
		></ToggleGroup
	>
{:else if name === 'Popover'}
	<Popover bind:open aria-label="Collection options" align="start" class="w-64"
		>{#snippet trigger({ props })}<Button {...props} variant="secondary">Collection options</Button
			>{/snippet}
		<div class="grid justify-items-start gap-4">
			<Label><Checkbox bind:checked />Show photo captions</Label><Button
				size="sm"
				onclick={() => (open = false)}>Done</Button
			>
		</div></Popover
	>
{:else if name === 'Menu' || name === 'MenuItem' || name === 'MenuSeparator'}
	<div class="flex items-center gap-4">
		<Menu label="Post actions" align="start">
			{#snippet trigger({ props })}<IconButton {...props} label="More"
					><Icon img={Ellipsis} /></IconButton
				>{/snippet}
			<MenuItem icon={Pencil} onselect={() => (status = 'Edit chosen.')}>Edit</MenuItem>
			<MenuItem icon={EyeOff} disabled>Hide</MenuItem>
			<MenuSeparator />
			<MenuItem icon={Trash2} destructive onselect={() => (status = 'Delete chosen.')}
				>Delete</MenuItem
			>
		</Menu>
		{#if status}<p class="text-sm text-base-600 dark:text-base-400" role="status">{status}</p>{/if}
	</div>
{:else if name === 'EmojiPicker'}
	<div class="flex items-center gap-4">
		<Popover bind:open aria-label="Pick an emoji" align="start" class="overflow-hidden p-0">
			{#snippet trigger({ props })}<IconButton {...props} label="React"
					><Icon img={SmilePlus} /></IconButton
				>{/snippet}
			<EmojiPicker
				onselect={(emoji) => {
					open = false;
					reaction = emoji;
				}}
			/>
		</Popover>
		{#if reaction}<p class="text-2xl" role="status" aria-label="Reaction {reaction}">
				{reaction}
			</p>{/if}
	</div>
{:else if name === 'InlineEditor'}
	<InlineEditor label="Collection title" bind:value singleLine class="w-full text-xl font-medium" />
{:else if name === 'RichTextEditor'}
	<RichTextEditor
		label="Description"
		placeholder="Write something…"
		value={description}
		markdown
		embeds
		class="w-full text-sm"
	/>
{:else if name === 'PostComposer'}
	<div
		class="w-full overflow-hidden rounded-panel border border-base-300 dark:border-[color-mix(in_srgb,var(--base-800)_80%,var(--base-950))]"
	>
		<PostComposer
			author={{ name: 'Mika Chen' }}
			{searchActors}
			features={compact ? { interactions: false, languages: false, video: false } : {}}
			onsubmit={async () => {}}
		/>
	</div>
{:else if name === 'PostComposerDialog'}
	<Button onclick={() => (open = true)}>New post</Button>
	<PostComposerDialog
		bind:open
		author={{ name: 'Mika Chen' }}
		{searchActors}
		onsubmit={async () => {}}
	/>
{:else if name === 'CharRing'}
	<CharRing length={285} max={300} />
{/if}
