<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button, Heading } from '#lib';

	const variants = [
		{
			path: '/examples/page-editor/v3',
			name: 'v3 · The finished prototype',
			text: 'Variant A with the decisions made: one + with Elements, Sections and Page, a marked current section, one section by default, and a sidebar for structure.'
		},
		{
			path: '/examples/page-editor/a',
			name: 'A · Inline',
			text: 'The page is the editor: click a card and its settings open next to it, as a sheet on a phone. One small bar adds things and changes the look.'
		},
		{
			path: '/examples/page-editor/b',
			name: 'B · Blocks',
			text: 'The page is a document of blocks with handles. A line at the end takes “/” for the block menu, a pasted link, or plain text.'
		},
		{
			path: '/examples/page-editor/c',
			name: 'C · Outline',
			text: 'The page is a list you reorder and open, with the real page beside it as a live preview. Cards follow their order; nothing is dragged on the page.'
		}
	] as const;
	const sites = [
		{ id: 'new', label: 'New' },
		{ id: 'links', label: 'Links' },
		{ id: 'sections', label: 'Sections' },
		{ id: 'multipage', label: 'Several pages' }
	];
	// The same editor with another app's list of element types.
	const otherHost = '/examples/page-editor/v3';
</script>

<svelte:head><title>Page editor · Atmo Kit</title></svelte:head>

<main class="atmo min-h-dvh bg-base-50 px-5 py-12 text-base-950 dark:bg-base-925 dark:text-base-50">
	<div class="mx-auto grid max-w-2xl gap-10">
		<Heading>Page editor</Heading>
		{#each variants as variant (variant.path)}
			<section class="grid gap-3">
				<h2 class="font-medium">{variant.name}</h2>
				<p class="text-sm text-base-600 dark:text-base-400">{variant.text}</p>
				<div class="-ml-3 flex flex-wrap">
					{#each sites as site (site.id)}
						<Button variant="link" class="px-3" href="{resolve(variant.path)}?site={site.id}"
							>{site.label}</Button
						>
					{/each}
					{#if variant.path === otherHost}
						<Button variant="link" class="px-3" href="{resolve(variant.path)}?host=social"
							>Another app's elements</Button
						>
					{/if}
				</div>
			</section>
		{/each}
	</div>
</main>
