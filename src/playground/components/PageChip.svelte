<script lang="ts">
	import type { LinkTargetProps } from '#lib';
	import { FileText } from '@sketchyicons/svelte';
	import { Icon } from '#lib';

	// How an app might show a link to one of its pages: a chip that opens the page's route.
	let { href, children }: LinkTargetProps = $props();
</script>

<!-- An app-made href, already checked by Kit (`linkTargetHref`). -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->
<a
	{href}
	class="inline-flex items-baseline gap-1 rounded-md bg-accent-500/10 px-1.5 text-accent-700 no-underline hover:bg-accent-500/20 dark:text-accent-300"
	><Icon img={FileText} size={14} class="self-center" />{@render children()}</a
>
<!-- eslint-enable svelte/no-navigation-without-resolve -->
