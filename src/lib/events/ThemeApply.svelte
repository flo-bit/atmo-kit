<script lang="ts">
	import { accentColors, baseColors } from '../palettes.js';
	import { inlineScript, THEME_APPLY_SCRIPT } from '../csp.js';
	let { accentColor = 'pink', baseColor = 'zinc' }: { accentColor?: string; baseColor?: string } =
		$props();
	const bases: readonly string[] = [...baseColors, 'sand', 'sage'];
	const accents: readonly string[] = accentColors;
	const allColors = [...bases, ...accents];
	let accent = $derived(accents.includes(accentColor) ? accentColor : 'pink');
	let base = $derived(bases.includes(baseColor) ? baseColor : 'zinc');
	// Sets the palette before paint. The body is constant (see `kitInlineScriptHashes`); the names
	// travel in escaped attributes, and the script takes only names from its own lists.
	let script = $derived(inlineScript(THEME_APPLY_SCRIPT, { accent, base }));
	$effect(() => {
		const element = document.documentElement;
		element.classList.remove(...allColors);
		element.classList.add(accent, base);
		return () => {
			element.classList.remove(...allColors);
			element.classList.add('pink', 'zinc');
		};
	});
</script>

<svelte:head>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- constant body, escaped palette names -->
	{@html script}
</svelte:head>
