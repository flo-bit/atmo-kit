<script lang="ts">
	import { ArrowDown, ArrowUp, X } from '@sketchyicons/svelte';
	import Button from '../components/Button.svelte';
	import Icon from '../components/Icon.svelte';
	import IconButton from '../components/IconButton.svelte';
	import Input from '../components/Input.svelte';
	import Label from '../components/Label.svelte';
	import Textarea from '../components/Textarea.svelte';
	import type { GroupGalleryValues } from '../groups-data.js';
	import { line } from '../styles.js';

	// A gallery being made or changed: title, description, and its photos in order, each with
	// alt text. It only collects the values; the app shrinks and uploads the files and writes
	// the records in `onsave`, and throws an `Error` whose message is shown here when that
	// fails. `status` lets it say how far it is ("Uploading 2 of 5…").
	let {
		gallery,
		maxPhotos = 20,
		accept = 'image/*',
		submit: submitLabel = 'Save',
		onsave,
		oncancel
	}: {
		/** The gallery as it is, when changing one. Each photo's `id` comes back in `onsave`. */
		gallery?: {
			title: string;
			description?: string;
			photos: readonly { id: string; src: string; alt?: string }[];
		};
		maxPhotos?: number;
		/** The file input's `accept`. */
		accept?: string;
		submit?: string;
		onsave: (values: GroupGalleryValues, status: (text: string) => void) => void | Promise<void>;
		oncancel?: () => void;
	} = $props();

	type Row = { key: string; src: string; alt: string; id?: string; file?: File };
	const uid = $props.id();
	// The form starts from the gallery as it is and is the person's from then on.
	// svelte-ignore state_referenced_locally
	let title = $state(gallery?.title ?? '');
	// svelte-ignore state_referenced_locally
	let description = $state(gallery?.description ?? '');
	// svelte-ignore state_referenced_locally
	let rows = $state<Row[]>(
		(gallery?.photos ?? []).map((photo) => ({
			key: photo.id,
			id: photo.id,
			src: photo.src,
			alt: photo.alt ?? ''
		}))
	);
	let input = $state<HTMLInputElement | null>(null);
	let saving = $state(false);
	let progress = $state('');
	let failed = $state('');
	let added = 0;
	const previews: string[] = [];
	$effect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)));

	let titleError = $derived(title.trim() ? '' : 'A gallery needs a title.');
	let photosError = $derived(rows.length ? '' : 'Add at least one photo.');
	let full = $derived(rows.length >= maxPhotos);

	function choose(event: Event) {
		const target = event.currentTarget as HTMLInputElement;
		failed = '';
		for (const file of target.files ?? []) {
			if (!file.type.startsWith('image/')) continue;
			if (rows.length >= maxPhotos) {
				failed = `A gallery holds up to ${maxPhotos} photos.`;
				break;
			}
			const src = URL.createObjectURL(file);
			previews.push(src);
			rows.push({ key: `new-${added++}`, src, alt: '', file });
		}
		target.value = '';
	}

	function move(index: number, by: -1 | 1) {
		const to = index + by;
		if (to < 0 || to >= rows.length) return;
		[rows[index], rows[to]] = [rows[to], rows[index]];
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (titleError || photosError || saving) return;
		saving = true;
		failed = '';
		progress = '';
		try {
			await onsave(
				{
					title: title.trim(),
					description: description.trim(),
					photos: rows.map((row) =>
						row.file
							? { file: row.file, alt: row.alt.trim() }
							: { id: row.id!, alt: row.alt.trim() }
					)
				},
				(text) => (progress = text)
			);
		} catch (e) {
			failed = (e instanceof Error && e.message) || "That couldn't be saved. Try again.";
		} finally {
			saving = false;
			progress = '';
		}
	}
</script>

<form class="grid gap-5" onsubmit={submit} novalidate>
	<div class="grid gap-1.5">
		<Label for="{uid}-title">Title</Label>
		<Input id="{uid}-title" bind:value={title} maxlength={100} required />
	</div>

	<div class="grid gap-1.5">
		<Label for="{uid}-description">Description</Label>
		<Textarea id="{uid}-description" bind:value={description} rows={3} maxlength={1000} />
	</div>

	<div class="grid gap-2">
		<div class="flex items-center justify-between gap-3">
			<span class="text-[.8125rem] font-medium">Photos</span>
			<input
				bind:this={input}
				type="file"
				{accept}
				multiple
				class="sr-only"
				tabindex="-1"
				aria-hidden="true"
				onchange={choose}
			/>
			<Button variant="secondary" size="sm" disabled={full || saving} onclick={() => input?.click()}
				>Add photos</Button
			>
		</div>
		{#if rows.length}
			<ol class="border-t {line}">
				{#each rows as row, index (row.key)}
					<li class="flex items-start gap-3 border-b py-3 {line}">
						<img
							src={row.src}
							alt=""
							loading="lazy"
							decoding="async"
							class="size-20 shrink-0 rounded-lg object-cover"
						/>
						<div class="grid min-w-0 flex-1 gap-1.5">
							<Label for="{uid}-alt-{row.key}">Alt text for photo {index + 1}</Label>
							<Textarea
								id="{uid}-alt-{row.key}"
								bind:value={row.alt}
								rows={2}
								maxlength={1000}
								placeholder="What the photo shows"
								class="min-h-0"
							/>
						</div>
						<div class="flex shrink-0 flex-col">
							<IconButton
								label="Move photo {index + 1} up"
								size="sm"
								disabled={index === 0 || saving}
								onclick={() => move(index, -1)}><Icon img={ArrowUp} size={16} /></IconButton
							>
							<IconButton
								label="Move photo {index + 1} down"
								size="sm"
								disabled={index === rows.length - 1 || saving}
								onclick={() => move(index, 1)}><Icon img={ArrowDown} size={16} /></IconButton
							>
							<IconButton
								label="Remove photo {index + 1}"
								size="sm"
								disabled={saving}
								onclick={() => rows.splice(index, 1)}><Icon img={X} size={16} /></IconButton
							>
						</div>
					</li>
				{/each}
			</ol>
		{:else}
			<p class="text-sm text-base-600 dark:text-base-400">No photos yet.</p>
		{/if}
	</div>

	{#if failed}<p role="alert" class="text-sm">{failed}</p>{/if}
	<div class="flex items-center justify-end gap-2">
		{#if progress}<p role="status" class="mr-auto text-sm text-base-600 dark:text-base-400">
				{progress}
			</p>{/if}
		{#if oncancel}<Button variant="secondary" onclick={oncancel} disabled={saving}>Cancel</Button
			>{/if}
		<Button type="submit" loading={saving} disabled={!!titleError || !!photosError}
			>{submitLabel}</Button
		>
	</div>
</form>
