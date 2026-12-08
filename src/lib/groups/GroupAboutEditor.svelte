<script lang="ts">
	import Button from '../components/Button.svelte';
	import Input from '../components/Input.svelte';
	import Label from '../components/Label.svelte';
	import Select from '../components/Select.svelte';
	import Textarea from '../components/Textarea.svelte';
	import {
		GROUP_JOIN_POLICIES,
		GROUP_PICTURE_TYPES,
		groupJoinPolicyText,
		isGroupWebsite,
		type GroupAboutValues,
		type GroupSummary
	} from '../groups-data.js';
	import GroupAvatar from './GroupAvatar.svelte';

	// What an admin edits about a group: name, picture, description, website and how people
	// join. It only collects and checks the values; the app saves them in `onsave` (as the
	// group) and throws an `Error` whose message is shown here when that fails.
	let {
		group,
		maxPictureBytes = 1_000_000,
		onsave,
		oncancel
	}: {
		group: Pick<GroupSummary, 'name' | 'description' | 'avatar' | 'website' | 'joinPolicy'>;
		maxPictureBytes?: number;
		onsave: (values: GroupAboutValues) => void | Promise<void>;
		oncancel?: () => void;
	} = $props();

	const uid = $props.id();
	// The form starts from the group as it is and is the person's from then on.
	// svelte-ignore state_referenced_locally
	let name = $state(group.name);
	// svelte-ignore state_referenced_locally
	let description = $state(group.description ?? '');
	// svelte-ignore state_referenced_locally
	let website = $state(group.website ?? '');
	// svelte-ignore state_referenced_locally
	let joinPolicy = $state<string | undefined>(group.joinPolicy ?? 'approval');
	let picture = $state<File | null | undefined>();
	let preview = $state<string>();
	let saving = $state(false);
	let failed = $state('');
	let pictureError = $state('');
	let input = $state<HTMLInputElement | null>(null);

	let nameError = $derived(name.trim() ? '' : 'A group needs a name.');
	let websiteError = $derived(isGroupWebsite(website) ? '' : 'Start the website with https://');
	let shown = $derived(picture === null ? undefined : (preview ?? group.avatar));

	$effect(() => {
		const url = preview;
		return () => {
			if (url) URL.revokeObjectURL(url);
		};
	});

	function choose(event: Event) {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (!file) return;
		pictureError = '';
		if (!GROUP_PICTURE_TYPES.includes(file.type)) pictureError = 'Use a PNG, JPEG or WebP picture.';
		else if (file.size > maxPictureBytes)
			pictureError = `That picture is too large. Use one under ${Math.round(maxPictureBytes / 100_000) / 10} MB.`;
		if (pictureError) return;
		picture = file;
		preview = URL.createObjectURL(file);
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (nameError || websiteError || saving) return;
		saving = true;
		failed = '';
		try {
			await onsave({
				name: name.trim(),
				description: description.trim(),
				website: website.trim(),
				joinPolicy: (joinPolicy ?? 'approval') as GroupAboutValues['joinPolicy'],
				picture
			});
		} catch (e) {
			failed = (e instanceof Error && e.message) || "That couldn't be saved. Try again.";
		} finally {
			saving = false;
		}
	}
</script>

<form class="grid gap-5" onsubmit={submit} novalidate>
	<div class="flex items-center gap-4">
		<GroupAvatar name={name || 'Group'} src={shown} size={72} />
		<div class="flex flex-wrap gap-2">
			<input
				bind:this={input}
				type="file"
				accept={GROUP_PICTURE_TYPES.join(',')}
				class="sr-only"
				tabindex="-1"
				aria-hidden="true"
				onchange={choose}
			/>
			<Button variant="secondary" size="sm" onclick={() => input?.click()}
				>{shown ? 'Change picture' : 'Add a picture'}</Button
			>
			{#if shown}
				<Button
					variant="ghost"
					size="sm"
					onclick={() => {
						picture = null;
						preview = undefined;
						if (input) input.value = '';
					}}>Remove</Button
				>
			{/if}
		</div>
	</div>
	{#if pictureError}<p role="alert" class="-mt-3 text-sm">{pictureError}</p>{/if}

	<div class="grid gap-1.5">
		<Label for="{uid}-name">Name</Label>
		<Input
			id="{uid}-name"
			bind:value={name}
			maxlength={64}
			required
			aria-invalid={nameError ? 'true' : undefined}
			aria-describedby={nameError ? `${uid}-name-error` : undefined}
		/>
		{#if nameError}<p id="{uid}-name-error" class="text-sm">{nameError}</p>{/if}
	</div>

	<div class="grid gap-1.5">
		<Label for="{uid}-description">Description</Label>
		<Textarea id="{uid}-description" bind:value={description} rows={4} maxlength={2000} />
	</div>

	<div class="grid gap-1.5">
		<Label for="{uid}-website">Website</Label>
		<Input
			id="{uid}-website"
			type="url"
			inputmode="url"
			placeholder="https://"
			bind:value={website}
			aria-invalid={websiteError ? 'true' : undefined}
			aria-describedby={websiteError ? `${uid}-website-error` : undefined}
		/>
		{#if websiteError}<p id="{uid}-website-error" class="text-sm">{websiteError}</p>{/if}
	</div>

	<div class="grid gap-1.5">
		<Label for="{uid}-join">Who can join</Label>
		<Select id="{uid}-join" bind:value={joinPolicy}>
			{#each GROUP_JOIN_POLICIES as policy (policy)}
				<option value={policy}>{groupJoinPolicyText(policy)}</option>
			{/each}
		</Select>
	</div>

	{#if failed}<p role="alert" class="text-sm">{failed}</p>{/if}
	<div class="flex justify-end gap-2">
		{#if oncancel}<Button variant="secondary" onclick={oncancel} disabled={saving}>Cancel</Button
			>{/if}
		<Button type="submit" loading={saving} disabled={!!nameError || !!websiteError}>Save</Button>
	</div>
</form>
