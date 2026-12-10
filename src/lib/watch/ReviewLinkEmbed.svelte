<script lang="ts">
	import { EyeOff } from '@sketchyicons/svelte';
	import { tick } from 'svelte';
	import Avatar from '../components/Avatar.svelte';
	import Icon from '../components/Icon.svelte';
	import type { LinkEmbedProps } from '../embeds/types.js';
	import { cn } from '../utils.js';
	import { posterUrl } from './images.js';
	import type { ReviewLinkEmbedRef } from './link-embed.js';
	import { linkTarget } from './links.js';
	import { handleLabel } from './media.js';
	import PosterPlaceholder from './PosterPlaceholder.svelte';
	import Rating from './Rating.svelte';
	import type { ReviewCardModel } from './types.js';

	let { url, ref, data, fallback }: LinkEmbedProps<ReviewLinkEmbedRef, ReviewCardModel> = $props();

	let found = $state.raw<{ url: string; review: ReviewCardModel | null }>();
	let loaded = $derived(data !== undefined ? data : found?.url === url ? found.review : null);
	// The title is the link's name: without one, the link stays a link.
	let review = $derived(loaded?.media.title.trim() ? loaded : null);
	$effect(() => {
		if (data !== undefined) return;
		const link = url;
		const current = ref;
		const controller = new AbortController();
		current
			.load({ actor: current.actor, rkey: current.rkey }, { signal: controller.signal })
			.then((loaded) => {
				if (!controller.signal.aborted) found = { url: link, review: loaded };
			})
			.catch(() => {});
		return () => controller.abort();
	});

	let text = $derived(review?.text.trim() ?? '');
	let revealed = $state(false);
	let spoilerHidden = $derived(!!review?.containsSpoilers && !!text && !revealed);
	let textElement = $state<HTMLElement>();
	let handle = $derived(review ? handleLabel(review.author.handle) : '');
	let image = $derived(posterUrl(review?.media.poster, 'w185'));

	async function reveal() {
		revealed = true;
		// The button was focused and is gone: keep the keyboard where the text now is.
		await tick();
		textElement?.focus();
	}
</script>

{#if review}
	<article
		class="relative flex max-w-md gap-3 rounded-lg border border-base-300 p-2 transition-colors hover:bg-base-200/60 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-accent-700 dark:border-base-800 dark:hover:bg-base-800/50 dark:has-[a:focus-visible]:outline-accent-300"
	>
		<div
			class="aspect-2/3 w-14 shrink-0 self-start overflow-hidden rounded-md border border-base-200 bg-base-100 dark:border-white/10 dark:bg-base-900"
		>
			{#if image}
				<img src={image} alt="" class="size-full object-cover" loading="lazy" draggable="false" />
			{:else}
				<PosterPlaceholder
					title={review.media.title}
					year={review.media.year}
					class="p-1 text-[9px] leading-tight"
				/>
			{/if}
		</div>
		<div class="min-w-0 flex-1 py-0.5">
			<a
				href={ref.href}
				{...linkTarget(ref.href)}
				class="line-clamp-2 text-sm leading-snug font-semibold text-base-900 outline-none after:absolute after:inset-0 dark:text-white"
			>
				{review.media.title}
				{#if review.media.year}
					<span class="ml-1 font-normal text-base-600 dark:text-base-400">{review.media.year}</span>
				{/if}
			</a>
			{#if review.rating > 0}
				<div class="mt-1"><Rating rating={review.rating} size="size-3.5" /></div>
			{/if}
			{#if text}
				<div class={cn('relative mt-1.5', spoilerHidden && 'overflow-hidden rounded-md')}>
					<p
						bind:this={textElement}
						tabindex="-1"
						class={cn(
							'line-clamp-3 text-[13px] leading-snug break-words text-base-800 outline-none dark:text-base-200',
							spoilerHidden && 'line-clamp-2 opacity-35 blur-sm select-none'
						)}
						aria-hidden={spoilerHidden}
					>
						{text}
					</p>
					{#if spoilerHidden}
						<button
							type="button"
							onclick={reveal}
							class="absolute inset-0 z-10 flex cursor-pointer items-center justify-center gap-1.5 rounded-md bg-base-50/65 text-xs font-semibold text-base-900 backdrop-blur-[2px] transition-colors hover:bg-base-50/55 focus-visible:outline-2 focus-visible:outline-accent-700 dark:bg-base-950/65 dark:text-white dark:hover:bg-base-950/55 dark:focus-visible:outline-accent-300"
						>
							<Icon img={EyeOff} class="size-3.5" strokeWidth={1.5} aria-hidden="true" />
							Show spoilers
						</button>
					{/if}
				</div>
			{/if}
			<span
				class="mt-1.5 flex min-w-0 items-center gap-1.5 text-xs text-base-600 dark:text-base-400"
			>
				<Avatar name={handle} src={review.author.avatarUrl} size={16} aria-hidden="true" />
				<span class="truncate">
					{#if review.author.displayName}
						<span class="font-medium text-base-800 dark:text-base-200"
							>{review.author.displayName}</span
						>
					{/if}
					{handle}
				</span>
			</span>
		</div>
	</article>
{:else}
	{@render fallback()}
{/if}
