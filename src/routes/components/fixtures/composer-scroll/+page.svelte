<script lang="ts">
	import { PostComposer, PostComposerDialog } from '#lib/index.js';

	// A page for src/tests/composer-scroll.e2e.ts: composers in the page, one capped, in a page long
	// enough to scroll, and the dialog composer.
	let open = $state(false);
</script>

<div class="mx-auto max-w-xl px-4 py-[60vh]">
	<button onclick={() => (open = true)}>New post</button>
	<div class="mt-8" data-testid="inline">
		<PostComposer layout="inline" replyTo={{ name: 'Mika' }} onsubmit={async () => {}} />
	</div>
	<div class="mt-8" data-testid="capped">
		<PostComposer
			layout="inline"
			class="max-h-40"
			text={'Line\n'.repeat(30)}
			onsubmit={async () => {}}
		/>
	</div>
	<div class="mt-8" data-testid="default">
		<PostComposer onsubmit={async () => {}} />
	</div>
	<div class="h-[150vh]"></div>
</div>
<PostComposerDialog bind:open onsubmit={async () => {}} />
