<script lang="ts">
	import { Button } from '#lib';
	import type { PageEditor } from './editor.svelte.js';

	let { ed }: { ed: PageEditor } = $props();
	let saving = $state(false);
</script>

<Button
	size="sm"
	loading={saving}
	onclick={() => {
		saving = true;
		setTimeout(() => {
			saving = false;
			ed.published = true;
			setTimeout(() => (ed.published = false), 2500);
		}, 600);
	}}>{ed.published ? 'Published' : 'Publish'}</Button
>
