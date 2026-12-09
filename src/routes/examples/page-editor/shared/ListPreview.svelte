<script lang="ts">
	import { Avatar } from '#lib';
	import { listSource, type PageEditor, type PageNode } from './editor.svelte.js';

	let { ed, node }: { ed: PageEditor; node: PageNode } = $props();
	let source = $derived(listSource(node));
	let count = $derived(node.generatedChildren?.maxItems ?? 3);
	const posts = $derived([
		ed.post,
		'Market on Saturday, stall 14. Come say hi.',
		'Finally found a blue I like.',
		'Studio is open again from Monday.',
		'Thank you for 500 orders.'
	]);
	const events = [
		{ title: 'Open studio', date: '2027-01-16', place: 'Kyoto' },
		{ title: 'Spring market', date: '2027-03-20', place: 'Osaka' },
		{ title: 'Glaze workshop', date: '2027-04-04', place: 'Kyoto' }
	];
	const day = (date: string) =>
		new Date(date).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' });
</script>

<ul class="grid gap-2">
	{#if source === 'posts'}
		{#each posts.slice(0, count) as text, index (index)}
			<li class="pe-card flex gap-3 p-4 text-sm">
				<Avatar name={ed.profile.name} src={ed.profile.avatar} size={32} />
				<div class="min-w-0">
					<p class="font-medium">
						{ed.profile.name} <span class="font-normal opacity-60">· {index + 1}d</span>
					</p>
					<p class="mt-0.5 opacity-80">{text}</p>
				</div>
			</li>
		{/each}
	{:else if source === 'blog'}
		{#each ed.documents.slice(0, count) as document (document.title)}
			<li class="pe-card p-4 text-sm">
				<p class="pe-heading font-semibold">{document.title}</p>
				{#if document.description}<p class="mt-0.5 opacity-80">{document.description}</p>{/if}
				<p class="mt-1 text-xs opacity-60">{day(document.date)}</p>
			</li>
		{/each}
	{:else}
		{#each events.slice(0, count) as event (event.title)}
			<li class="pe-card flex items-center justify-between gap-3 p-4 text-sm">
				<p class="pe-heading font-semibold">{event.title}</p>
				<p class="text-xs opacity-60">{day(event.date)} · {event.place}</p>
			</li>
		{/each}
	{/if}
</ul>
