<script lang="ts">
	import { AtmosphereLogo } from '#lib/logos.js';
	import * as logos from '#lib/logos-data.js';
	import Button from '#lib/components/Button.svelte';
	import DocumentTheme from '../../playground/DocumentTheme.svelte';

	let dark = $state(false);
	let mono = $state(false);
	const marks = Object.values(logos).sort((a, b) => a.name.localeCompare(b.name, 'en'));
</script>

<svelte:head><title>Atmosphere logos</title></svelte:head>
<DocumentTheme {dark} />
<main
	class="atmo zinc pink min-h-dvh bg-base-50 p-4 font-sans text-base-950 sm:p-8 dark:bg-base-950 dark:text-base-50"
>
	<div class="mb-8 flex flex-wrap items-center gap-2">
		<h1 class="mr-auto text-xl font-semibold">Atmosphere logos</h1>
		<Button
			size="sm"
			variant={mono ? 'primary' : 'secondary'}
			aria-pressed={mono}
			onclick={() => (mono = !mono)}>Mono</Button
		>
		<Button
			size="sm"
			variant={dark ? 'primary' : 'secondary'}
			aria-pressed={dark}
			onclick={() => (dark = !dark)}>Dark</Button
		>
	</div>
	<ul class="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-x-2 gap-y-6">
		{#each marks as logo (logo.id)}
			<li class="flex flex-col items-center text-sm" title={logo.id}>
				<div
					class="mb-1 grid size-14 place-items-center rounded-xl"
					class:bg-white={dark && !(mono && logo.mono) && logo.hasColor}
				>
					<AtmosphereLogo {logo} {mono} size={36} alt="" />
				</div>
				{logo.name}
			</li>
		{/each}
	</ul>
</main>
