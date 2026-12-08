<script lang="ts">
	import Button from '../components/Button.svelte';
	import Input from '../components/Input.svelte';
	import Label from '../components/Label.svelte';
	import Textarea from '../components/Textarea.svelte';

	// Invites one person by handle, with an optional note. The app resolves the handle and
	// writes the invite (as the group) in `oninvite`; an `Error` it throws is shown here, and
	// the form clears once it resolves.
	let {
		oninvite
	}: {
		oninvite: (handle: string, message?: string) => void | Promise<void>;
	} = $props();
	const uid = $props.id();
	let handle = $state('');
	let message = $state('');
	let sending = $state(false);
	let failed = $state('');
	let sent = $state('');

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		const who = handle.trim().replace(/^@/, '');
		if (!who || sending) return;
		sending = true;
		failed = sent = '';
		try {
			await oninvite(who, message.trim() || undefined);
			sent = `Invited @${who}`;
			handle = message = '';
		} catch (e) {
			failed = (e instanceof Error && e.message) || "That invitation couldn't be sent. Try again.";
		} finally {
			sending = false;
		}
	}
</script>

<form class="grid gap-3" onsubmit={submit}>
	<div class="grid gap-1.5">
		<Label for="{uid}-handle">Handle</Label>
		<Input
			id="{uid}-handle"
			bind:value={handle}
			placeholder="name.example.com"
			autocomplete="off"
			autocapitalize="none"
			spellcheck={false}
			required
		/>
	</div>
	<div class="grid gap-1.5">
		<Label for="{uid}-message">Message (optional)</Label>
		<Textarea id="{uid}-message" bind:value={message} rows={2} maxlength={2000} />
	</div>
	<div class="flex items-center justify-end gap-3">
		<p role="status" class="min-w-0 flex-1 text-sm">{failed || sent}</p>
		<Button type="submit" loading={sending} disabled={!handle.trim()}>Invite</Button>
	</div>
</form>
