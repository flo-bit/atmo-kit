<script lang="ts">
	import { onMount } from 'svelte';
	import { Badge } from '../../index.js';
	import { loadMap } from './load-map.js';
	import type { GeoLocation } from './locations.js';
	import { supportsWebGL2 } from './webgl.js';

	let { geoLocation }: { geoLocation: GeoLocation | null } = $props();

	let copied = $state(false);

	// Asked before the map mounts, not caught after: SvelteKit marks the whole page as failed
	// (`page.error`, the 500 title) for any error a boundary catches.
	// Only in the browser, and only for an event that has a place to show.
	let mounted = $state(false);
	onMount(() => {
		mounted = true;
	});
	let canShowMap = $derived(mounted && !!geoLocation && supportsWebGL2());

	// Fetched only once a map can be shown. Its place is held meanwhile, and given back if
	// the map cannot be fetched.
	let LocationMap: Awaited<ReturnType<typeof loadMap>>['default'] | undefined = $state.raw();
	let mapUnavailable = $state(false);
	$effect(() => {
		if (!canShowMap || LocationMap || mapUnavailable) return;
		loadMap().then(
			(module) => (LocationMap = module.default),
			() => (mapUnavailable = true)
		);
	});

	async function copyCoords() {
		if (!geoLocation) return;
		const text = `${geoLocation.lat.toFixed(5)}, ${geoLocation.lng.toFixed(5)}`;
		try {
			await navigator.clipboard.writeText(text);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			// Clipboard access is optional; the coordinates remain visible.
		}
	}
</script>

{#if geoLocation}
	<div class="mt-8 mb-8">
		<div class="mb-3 flex items-baseline gap-2">
			<p class="text-xs font-semibold tracking-wider text-base-600 uppercase dark:text-base-400">
				Location:
			</p>
			<button
				type="button"
				onclick={copyCoords}
				class="ml-auto cursor-pointer transition-opacity active:opacity-60"
				title="Copy coordinates"
				aria-label="Copy coordinates"
			>
				<Badge variant="outline" class="font-mono">
					{copied ? 'Copied!' : `${geoLocation.lat.toFixed(5)}, ${geoLocation.lng.toFixed(5)}`}
				</Badge>
			</button>
		</div>
		<!-- The map needs WebGL2, which some browsers and devices lack. Without it the address and
		     the map links below still stand. The boundary is for a map that fails all the same. -->
		{#if canShowMap && !mapUnavailable}
			<svelte:boundary onerror={() => {}}>
				<div class="h-64 w-full overflow-hidden rounded-xl">
					{#if LocationMap}
						<LocationMap lat={geoLocation.lat} lng={geoLocation.lng} />
					{/if}
				</div>
				{#snippet failed()}{/snippet}
			</svelte:boundary>
		{/if}
		<p class="mt-3 text-sm [overflow-wrap:anywhere] text-base-700 dark:text-base-200">
			{geoLocation.label}
		</p>
		<p class="mt-1 text-xs text-base-600 dark:text-base-400">
			Open in
			<a
				href={geoLocation.googleMapsUrl}
				target="_blank"
				rel="noopener noreferrer"
				class="text-base-700 hover:underline dark:text-base-300"
			>
				Google Maps
			</a>
			|
			<a
				href={geoLocation.osmUrl}
				target="_blank"
				rel="noopener noreferrer"
				class="text-base-700 hover:underline dark:text-base-300"
			>
				OpenStreetMap
			</a>
		</p>
	</div>
{/if}
