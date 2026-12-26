<script lang="ts">
	import Button from '../lib/components/Button.svelte';
	import Input from '../lib/components/Input.svelte';
	import Modal from '../lib/components/Modal.svelte';

	let profile = $state(false);
	let change = $state(false);
</script>

<section class="atmo blue p-8">
	<Button onclick={() => (profile = true)}>Edit profile</Button>
	<Modal bind:open={profile} title="Profile">
		<Input data-autofocus disabled aria-label="Current email" value="alex@example.com" />
		<Button class="mt-4" onclick={() => (change = true)}>Change email</Button>
		<Modal bind:open={change} title="Change email">
			<Input data-autofocus aria-label="New email" />
		</Modal>
	</Modal>
</section>
