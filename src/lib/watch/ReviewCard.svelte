<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { WatchLinks } from './links.js';
	import type { MediaSummary, ReviewCardModel } from './types.js';

	/** The app's liking. The card shows a change at once and takes it back when a call rejects. */
	export type ReviewLikes = {
		/** Resolves with the like's URI; `created: false` when the viewer had liked it already. */
		like: (review: ReviewCardModel) => Promise<{ uri: string; created?: boolean }>;
		/** Takes the viewer's like (`likeUri`) back. */
		unlike: (review: ReviewCardModel, likeUri: string) => Promise<void>;
	};

	export type ReviewCardProps = {
		review: ReviewCardModel;
		/** The signed-in viewer. Their like (`review.viewerLikeUri`) shows only with it. */
		viewerDid?: string | null;
		/** The title and its poster. Off on the title's own page. */
		showItem?: boolean;
		/** For rows of cards: the stars sit under the name and the text is cut short. */
		compact?: boolean;
		/** Show text marked as spoilers without a click. */
		revealSpoilers?: boolean;
		/**
		 * Opens the full review: the date becomes a button for it, a click anywhere on the card
		 * that is not on a link opens it too, and so does a spoiler's cover.
		 */
		onopen?: () => void;
		/**
		 * Liking. Without it the card shows how many likes there are, and nothing to press; so
		 * it does for a signed-out viewer without `onsignin`.
		 */
		likes?: ReviewLikes;
		/** A signed-out viewer pressed like. */
		onsignin?: () => void;
		/** Where the title, author and comments lead. Defaults to atmo.watch. */
		links?: Partial<WatchLinks>;
		/** Wraps the small poster, e.g. in the app's poster actions: render `poster` inside. */
		posterActions?: Snippet<[poster: Snippet, media: MediaSummary]>;
		class?: string;
	};
</script>

<script lang="ts">
	import { EyeOff, Heart, MessageCircle, Repeat } from '@sketchyicons/svelte';
	import { tick } from 'svelte';
	import Avatar from '../components/Avatar.svelte';
	import Icon from '../components/Icon.svelte';
	import { cn } from '../utils.js';
	import { formatDateTime, formatRelativeDateTime } from './dates.js';
	import { posterUrl } from './images.js';
	import { linkTarget, withWatchLinks } from './links.js';
	import { handleLabel } from './media.js';
	import PosterPlaceholder from './PosterPlaceholder.svelte';
	import Rating from './Rating.svelte';

	let {
		review,
		viewerDid = null,
		showItem = true,
		compact = false,
		revealSpoilers = false,
		onopen,
		likes,
		onsignin,
		links,
		posterActions,
		class: className
	}: ReviewCardProps = $props();

	let to = $derived(withWatchLinks(links));
	let imageUrl = $derived(posterUrl(review.media.poster, 'w342'));
	let itemUrl = $derived(to.media(review.media));
	let profileUrl = $derived(to.profile(review.author));
	let handle = $derived(handleLabel(review.author.handle));
	let reviewUrl = $derived(to.review(review));
	let text = $derived(review.text.trim());
	let createdAtLabel = $derived(formatRelativeDateTime(review.createdAt));
	let createdAtTitle = $derived(formatDateTime(review.createdAt));
	let hasSpoilerText = $derived(review.containsSpoilers && Boolean(text));
	let spoilerRevealed = $state(false);
	let spoilerHidden = $derived(hasSpoilerText && !revealSpoilers && !spoilerRevealed);
	let textElement = $state<HTMLElement>();
	const uid = $props.id();
	// Pressing like must do something: like, or ask a signed-out viewer to sign in.
	let canLike = $derived(Boolean(likes && (viewerDid || onsignin)));
	let liking = $state(false);
	let interactionError = $state('');
	// Assigned optimistically while liking; they follow the review and the viewer again
	// when those change, e.g. after signing out.
	let viewerLikeUri = $derived(viewerDid ? (review.viewerLikeUri ?? null) : null);
	let liked = $derived(Boolean(viewerLikeUri));
	let likeCount = $derived(review.likeCount);
	let likesLabel = $derived(`${likeCount} ${likeCount === 1 ? 'like' : 'likes'}`);

	const focusRing =
		'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 dark:focus-visible:outline-accent-400';
	const countClass =
		'-m-1.5 inline-flex min-h-7 min-w-7 items-center justify-center gap-1 rounded-md p-1.5';

	/** A click on the card opens it; links, buttons and selected text keep their own behavior. */
	function openReview(event: MouseEvent) {
		if (!onopen || event.defaultPrevented || window.getSelection()?.toString()) return;
		const target = event.target;
		if (target instanceof Element && target.closest('a, button, input, textarea, select')) return;
		onopen();
	}

	async function handleSpoilerClick() {
		if (onopen) {
			onopen();
			return;
		}
		spoilerRevealed = true;
		// The cover was focused and is gone: keep the keyboard where the text now is.
		await tick();
		textElement?.focus();
	}

	async function toggleLike() {
		interactionError = '';
		if (!viewerDid) {
			onsignin?.();
			return;
		}
		if (liking || !likes) return;

		const previousLikeUri = viewerLikeUri;
		const wasLiked = liked;
		const previousLikeCount = likeCount;
		liked = !wasLiked;
		likeCount = wasLiked ? Math.max(0, likeCount - 1) : likeCount + 1;
		liking = true;

		try {
			if (wasLiked) {
				if (!previousLikeUri) throw new Error('Could not find your like.');
				await likes.unlike(review, previousLikeUri);
				viewerLikeUri = null;
			} else {
				const result = await likes.like(review);
				viewerLikeUri = result.uri;
				if (result.created === false) likeCount = previousLikeCount;
			}
		} catch (cause) {
			viewerLikeUri = previousLikeUri;
			liked = wasLiked;
			likeCount = previousLikeCount;
			interactionError = cause instanceof Error ? cause.message : 'Could not update like.';
		} finally {
			liking = false;
		}
	}
</script>

{#snippet poster()}
	<a
		href={itemUrl}
		{...linkTarget(itemUrl)}
		aria-label={review.media.title}
		class="block aspect-2/3 w-full overflow-hidden rounded-md border border-base-200 bg-base-100 transition-opacity hover:opacity-75 dark:border-white/10 dark:bg-base-900"
	>
		{#if imageUrl}
			<img
				src={imageUrl}
				alt={`Poster for ${review.media.title}`}
				class="size-full object-cover"
				loading="lazy"
				draggable="false"
			/>
		{:else}
			<PosterPlaceholder
				title={review.media.title}
				year={review.media.year}
				class="p-1 text-[10px] leading-tight"
			/>
		{/if}
	</a>
{/snippet}

<!-- With `onopen`, a click on the card is a pointer convenience only: the date is the button. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<article
	onclick={openReview}
	class={cn(
		'flex gap-3 sm:gap-4',
		compact ? 'p-4' : showItem ? 'p-3 sm:p-4' : 'py-3 sm:py-4',
		onopen &&
			'cursor-pointer transition-colors hover:border-base-300 hover:bg-base-100 dark:hover:border-white/20 dark:hover:bg-black/35',
		className
	)}
>
	{#if showItem}
		<!-- A small poster. -->
		<div class="w-16 shrink-0 self-start sm:w-20">
			{#if posterActions}{@render posterActions(poster, review.media)}{:else}{@render poster()}{/if}
		</div>
	{/if}

	<div class={cn('min-w-0 flex-1 py-0.5', compact && 'flex flex-col')}>
		<header class="flex items-start justify-between gap-3">
			<div class="min-w-0">
				{#if showItem}
					<a
						href={itemUrl}
						{...linkTarget(itemUrl)}
						class={cn(
							'line-clamp-2 font-semibold text-base-900 transition-colors hover:text-accent-600 dark:text-white dark:hover:text-accent-300',
							focusRing
						)}
					>
						{review.media.title}
					</a>
				{/if}
				<a
					href={profileUrl}
					{...linkTarget(profileUrl)}
					class={cn(
						'group flex w-fit max-w-full items-center gap-2 transition-colors',
						focusRing,
						showItem ? 'mt-1 text-xs' : 'text-sm'
					)}
				>
					<Avatar
						name={handle}
						src={review.author.avatarUrl}
						size={showItem ? 20 : 28}
						aria-hidden="true"
					/>
					<span class="min-w-0 truncate">
						{#if review.author.displayName}
							<span
								class="font-semibold text-base-900 transition-colors group-hover:text-accent-600 dark:text-white dark:group-hover:text-accent-300"
							>
								{review.author.displayName}
							</span>
						{/if}
						<span
							class={cn(
								'transition-colors group-hover:text-accent-600 dark:group-hover:text-accent-300',
								review.author.displayName
									? 'ml-1.5 text-base-600 dark:text-base-400'
									: 'font-semibold text-base-900 dark:text-white'
							)}
						>
							{handle}
						</span>
					</span>
				</a>
				{#if createdAtLabel || onopen}
					<span class="mt-1 flex items-center gap-1.5 text-xs text-base-600 dark:text-base-500">
						{#snippet date()}
							{#if createdAtLabel}
								<time datetime={review.createdAt} title={createdAtTitle ?? undefined}>
									{createdAtLabel}
								</time>
							{/if}
						{/snippet}
						{#if onopen}
							<button
								type="button"
								onclick={onopen}
								class={cn(
									'rounded-sm transition-colors hover:text-base-800 hover:underline dark:hover:text-base-300',
									focusRing
								)}
							>
								{#if createdAtLabel}<span class="sr-only">Read the full review,</span>
									{@render date()}{:else}Read the full review{/if}
							</button>
						{:else}
							{@render date()}
						{/if}
						{#if review.isRevisit}
							<Icon img={Repeat} class="size-3" strokeWidth={1.8} aria-hidden="true" />
							<span class="sr-only">rewatch</span>
						{/if}
					</span>
				{/if}
				{#if compact && text && review.rating > 0}
					<div class="mt-2">
						<Rating rating={review.rating} size="size-4" />
					</div>
				{/if}
			</div>

			{#if text && !compact && review.rating > 0}
				<Rating rating={review.rating} size="size-3.5" />
			{/if}
		</header>

		{#if text}
			<div
				class={cn(
					'relative mt-3',
					spoilerHidden && 'h-20 overflow-hidden rounded-lg bg-base-100 dark:bg-base-900/60'
				)}
			>
				<p
					bind:this={textElement}
					tabindex="-1"
					class={cn(
						'text-sm leading-6 break-words whitespace-pre-wrap text-base-800 outline-none dark:text-base-100',
						compact && 'line-clamp-6',
						spoilerHidden && 'pointer-events-none line-clamp-4 opacity-35 blur-sm select-none'
					)}
					aria-hidden={spoilerHidden}
				>
					{text}
				</p>

				{#if spoilerHidden}
					<button
						type="button"
						onclick={handleSpoilerClick}
						aria-labelledby={`${uid}-spoiler-action`}
						aria-describedby={`${uid}-spoiler-warning`}
						class={cn(
							'absolute inset-0 flex size-full flex-col items-center justify-center gap-0.5 rounded-lg bg-base-50/65 px-4 text-center backdrop-blur-[2px] transition-colors hover:bg-base-50/55 dark:bg-base-950/65 dark:hover:bg-base-950/55',
							focusRing
						)}
					>
						<Icon
							img={EyeOff}
							class="size-4 text-base-600 dark:text-base-300"
							strokeWidth={1.5}
							aria-hidden="true"
						/>
						<span
							id={`${uid}-spoiler-warning`}
							class="text-xs font-semibold text-base-900 dark:text-white"
						>
							This review may contain spoilers
						</span>
						<span id={`${uid}-spoiler-action`} class="text-xs text-base-600 dark:text-base-400">
							{onopen ? 'Read the full review' : 'Show review'}
						</span>
					</button>
				{/if}
			</div>

			<div
				class={cn(
					'flex w-fit items-center gap-3 text-xs text-base-600 dark:text-base-500',
					compact ? 'mt-auto pt-3' : 'mt-3'
				)}
			>
				{#if canLike}
					<button
						type="button"
						onclick={toggleLike}
						disabled={liking}
						aria-pressed={liked}
						aria-label={`${liked ? 'Unlike' : 'Like'} this review${likeCount > 0 ? `, ${likesLabel}` : ''}`}
						class={cn(
							countClass,
							'transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent-600 disabled:cursor-wait dark:focus-visible:outline-accent-400',
							liked
								? 'text-accent-600 hover:text-accent-700 dark:text-accent-400 dark:hover:text-accent-300'
								: 'hover:text-base-800 dark:hover:text-base-300'
						)}
					>
						<Icon
							img={Heart}
							class="size-3.5 [&_path]:fill-[inherit]"
							fill={liked ? 'currentColor' : 'none'}
							strokeWidth={1.5}
							aria-hidden="true"
						/>
						{#if likeCount > 0}<span>{likeCount}</span>{/if}
					</button>
				{:else if likeCount > 0}
					<span class={cn(countClass, liked && 'text-accent-600 dark:text-accent-400')}>
						<Icon
							img={Heart}
							class="size-3.5 [&_path]:fill-[inherit]"
							fill={liked ? 'currentColor' : 'none'}
							strokeWidth={1.5}
							aria-hidden="true"
						/>
						<span aria-hidden="true">{likeCount}</span>
						<span class="sr-only">{likesLabel}</span>
					</span>
				{/if}

				<a
					href={reviewUrl}
					{...linkTarget(reviewUrl)}
					aria-label={`${review.commentCount} ${review.commentCount === 1 ? 'comment' : 'comments'} on this review`}
					class={cn(
						countClass,
						'transition-colors hover:text-base-800 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent-600 dark:hover:text-base-300 dark:focus-visible:outline-accent-400'
					)}
				>
					<Icon img={MessageCircle} class="size-3.5" strokeWidth={1.5} aria-hidden="true" />
					{#if review.commentCount > 0}<span>{review.commentCount}</span>{/if}
				</a>
			</div>

			{#if interactionError}
				<p class="mt-2 text-xs text-red-700 dark:text-red-300" role="status">{interactionError}</p>
			{/if}
		{:else}
			<div class="mt-4">
				<Rating rating={review.rating} size="size-6" />
			</div>
		{/if}
	</div>
</article>
