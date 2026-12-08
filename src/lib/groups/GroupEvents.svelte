<script lang="ts">
	import EventCard from '../events/EventCard.svelte';
	import type { FlatEventRecord } from '../events/contrail.js';
	import type { EventMediaUrl } from '../events/event-media.js';

	// Events in a group's calendar space, as `EventCard`s. The app sorts them and says where
	// each one opens.
	let {
		events,
		href,
		mediaUrl,
		empty = 'No events planned'
	}: {
		events: readonly FlatEventRecord[];
		/** Where an event opens. Defaults to its creator's page on atmo.rsvp. */
		href?: (event: FlatEventRecord) => string | undefined;
		/** Where an event's own images load from. */
		mediaUrl?: EventMediaUrl;
		empty?: string;
	} = $props();
</script>

{#if events.length}
	<ul class="grid gap-4">
		{#each events as event (event.uri)}
			<li><EventCard {event} href={href?.(event)} {mediaUrl} /></li>
		{/each}
	</ul>
{:else}
	<p class="py-10 text-center text-sm text-base-600 dark:text-base-400">{empty}</p>
{/if}
