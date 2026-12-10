<script lang="ts">
	import { Star } from '@sketchyicons/svelte';
	import Button from '../components/Button.svelte';
	import Icon from '../components/Icon.svelte';
	import { cn } from '../utils.js';
	import { getStar } from './api.js';
	import { formatCount } from './format.js';
	import { starRepo, unstarRepo } from './star.js';
	import type { RecordWriter } from './types.js';

	let {
		repo,
		count,
		write,
		viewer,
		fetch: read,
		class: className
	}: {
		/** The repository's DID. */
		repo: string;
		count?: number;
		write: RecordWriter;
		/** The signed-in account's DID, to find a star it gave before. */
		viewer?: string;
		fetch?: typeof fetch;
		class?: string;
	} = $props();

	// The URI of the viewer's star; undefined while it is looked up.
	let star = $state<string | null>();
	let added = $state(0);
	let busy = $state(false);
	let failed = $state(false);
	$effect(() => {
		const subject = repo;
		const account = viewer;
		added = 0;
		if (!account) {
			star = null;
			return;
		}
		star = undefined;
		const controller = new AbortController();
		getStar(account, subject, { fetch: read, signal: controller.signal })
			.then((uri) => (star = uri))
			.catch(() => {
				if (!controller.signal.aborted) star = null;
			});
		return () => controller.abort();
	});

	async function toggle() {
		if (busy || star === undefined) return;
		busy = true;
		failed = false;
		const before = star;
		// Shown at once, taken back if the write fails.
		added += before ? -1 : 1;
		star = before ? null : '';
		try {
			star = before ? (await unstarRepo(write, before), null) : await starRepo(write, repo);
		} catch {
			star = before;
			added += before ? 1 : -1;
			failed = true;
		} finally {
			busy = false;
		}
	}
	let shown = $derived(Math.max(0, (count ?? 0) + added));
</script>

<Button
	variant="secondary"
	size="sm"
	class={cn('min-h-7.5 gap-1 px-2', className)}
	disabled={star === undefined}
	aria-busy={busy}
	onclick={toggle}
>
	<Icon
		img={Star}
		size={14}
		class={star !== null && star !== undefined ? 'text-accent-700 dark:text-accent-300' : ''}
	/>
	{failed ? 'Try again' : star !== null && star !== undefined ? 'Starred' : 'Star'}
	{#if shown}<span class="text-base-600 tabular-nums dark:text-base-400">{formatCount(shown)}</span
		>{/if}
</Button>
