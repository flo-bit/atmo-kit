<script lang="ts">
	import { Pencil, Trash2 } from '@sketchyicons/svelte';
	import { Button, Menu, MenuItem, MenuSeparator } from '../lib/index.js';
	let {
		onedit,
		ondelete,
		onhide = () => {},
		onopen = () => {}
	}: {
		onedit: () => void;
		ondelete: () => void;
		onhide?: () => void;
		onopen?: () => void;
	} = $props();
</script>

<Menu label="Post actions">
	{#snippet trigger({ props })}<Button {...props}>More</Button>{/snippet}
	<MenuItem icon={Pencil} onselect={onedit}>Edit</MenuItem>
	<MenuItem disabled onselect={onhide}>Hide</MenuItem>
	<MenuItem href="#menu-link" onselect={onopen}>Open</MenuItem>
	<MenuItem href="https://example.com" target="_blank" disabled>Source</MenuItem>
	<MenuSeparator />
	<MenuItem icon={Trash2} destructive onselect={ondelete}>Delete</MenuItem>
</Menu>
