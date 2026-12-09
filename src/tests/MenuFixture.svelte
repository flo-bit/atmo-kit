<script lang="ts">
	import { Pencil, Trash2 } from '@sketchyicons/svelte';
	import { Button, Menu, MenuItem, MenuSeparator } from '../lib/index.js';
	let { onedit, ondelete }: { onedit: () => void; ondelete: () => void } = $props();
</script>

<Menu label="Post actions">
	{#snippet trigger({ props })}<Button {...props}>More</Button>{/snippet}
	<MenuItem icon={Pencil} onselect={onedit}>Edit</MenuItem>
	<MenuItem disabled>Hide</MenuItem>
	<MenuItem href="/p/1">Open</MenuItem>
	<MenuSeparator />
	<MenuItem icon={Trash2} destructive onselect={ondelete}>Delete</MenuItem>
</Menu>
