<script lang="ts">
	import type { Editor } from '@tiptap/core';
	import RichTextEditor from '../lib/components/RichTextEditor.svelte';
	import type { RichTextEditorProps } from '../lib/components/RichTextEditor.svelte';

	// The editor itself, for tests that set content as HTML.
	let { onready, ...props }: RichTextEditorProps & { onready: (editor: Editor) => void } = $props();
	let editor = $state<Editor | null>(null);
	$effect(() => {
		if (editor) onready(editor);
	});
</script>

<RichTextEditor {...props} bind:editor />
