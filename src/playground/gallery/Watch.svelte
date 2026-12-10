<script lang="ts">
	import { Checkbox, Label, LinkEmbed } from '#lib';
	import {
		ListCard,
		PosterCard,
		PosterGrid,
		PosterPlaceholder,
		Rating,
		RatingInput,
		RatingSummary,
		ReviewCard,
		watchReviewLinkEmbed,
		type ReviewCardModel,
		type ReviewLikes
	} from '#lib/watch.js';
	import { pause } from './fixtures.js';
	import { lists, playgroundLinks as links, reviews, titles } from './watch-fixtures.js';
	let { name, compact = false }: { name: string; compact?: boolean } = $props();

	let rating = $state(7),
		signedIn = $state(true),
		fail = $state(false),
		status = $state('');

	// Liking writes nowhere here.
	let liked = $state<Record<string, string | null>>({});
	const likes: ReviewLikes = {
		async like(review) {
			await pause();
			if (fail) throw new Error('Could not like the review.');
			const uri = `at://did:plc:viewer/social.popfeed.feed.like/${review.uri.split('/').pop()}`;
			liked[review.uri] = uri;
			return { uri };
		},
		async unlike(review) {
			await pause();
			if (fail) throw new Error('Could not unlike the review.');
			liked[review.uri] = null;
		}
	};
	const onopen = () => (status = 'The app would open the full review here.');
	const shown = (review: ReviewCardModel): ReviewCardModel =>
		review.uri in liked
			? {
					...review,
					viewerLikeUri: liked[review.uri],
					likeCount: review.likeCount + (liked[review.uri] ? 1 : 0)
				}
			: review;

	// A review linked in a post: the card reads the fixture instead of atmo.watch.
	const embeds = [
		watchReviewLinkEmbed({
			href: () => '/components/ReviewCard',
			load: async () => reviews[1]
		})
	];
</script>

<div class="w-full">
	{#if name === 'Rating'}
		<div class="flex flex-col gap-3">
			<Rating rating={9} />
			{#if !compact}
				<Rating rating={7} size="size-6" />
				<Rating rating={2} size="size-3.5" />
			{/if}
		</div>
	{:else if name === 'RatingInput'}
		<RatingInput bind:value={rating} starClass={compact ? 'size-7' : 'size-9'} />
		{#if !compact}
			<p class="mt-3 text-sm text-base-600 dark:text-base-400" role="status">
				{rating / 2} out of 5 stars
			</p>
		{/if}
	{:else if name === 'RatingSummary'}
		<RatingSummary
			score={7.4}
			count={128}
			histogram={[1, 2, 2, 4, 9, 14, 25, 31, 22, 18]}
			friendsScore={compact ? null : 8.2}
			friendsCount={compact ? 0 : 5}
		/>
	{:else if name === 'PosterPlaceholder'}
		<div class="flex gap-3">
			<div class="aspect-2/3 w-24 overflow-hidden rounded-md">
				<PosterPlaceholder title="Night Ferry" year="2008" />
			</div>
			{#if !compact}
				<div class="aspect-2/3 w-16 overflow-hidden rounded-md">
					<PosterPlaceholder title="Night Ferry" class="p-1 text-[10px] leading-tight" />
				</div>
			{/if}
		</div>
	{:else if name === 'PosterCard'}
		<div class={compact ? 'grid w-60 grid-cols-2 gap-4' : 'grid max-w-lg grid-cols-3 gap-4'}>
			<PosterCard item={titles[0]} {links} showTitle={!compact} />
			<PosterCard item={titles[2]} rating={7} {links} showTitle={!compact} />
			{#if !compact}<PosterCard item={titles[4]} {links} />{/if}
		</div>
	{:else if name === 'PosterGrid'}
		<PosterGrid
			items={compact ? titles.slice(0, 3) : titles}
			{links}
			class={compact ? 'mt-0 w-64 lg:grid-cols-3' : undefined}
		/>
	{:else if name === 'ReviewCard'}
		{#if compact}
			<ReviewCard review={reviews[0]} {links} {onopen} class="p-0 sm:p-0" />
		{:else}
			<div class="divide-y divide-base-200 dark:divide-base-800">
				{#each reviews as review, index (review.uri)}
					<!-- The first opens the full review, as on a title's page; the others do not. -->
					<ReviewCard
						review={shown(review)}
						{links}
						{likes}
						onopen={index === 0 ? onopen : undefined}
						viewerDid={signedIn ? 'did:plc:viewer' : null}
						onsignin={() => (status = 'The app would open its sign-in here.')}
					/>
				{/each}
			</div>
			<div class="mt-5 flex flex-wrap items-center gap-5">
				<Label><Checkbox bind:checked={signedIn} />Signed in</Label>
				<Label><Checkbox bind:checked={fail} />Simulate a failed write</Label>
			</div>
			<div class="mt-8">
				<LinkEmbed url="https://atmo.watch/profile/noor.example.com/review/3lwatchdemo2" {embeds} />
			</div>
		{/if}
	{:else if name === 'ListCard'}
		<div class={compact ? 'w-56' : 'grid max-w-lg gap-6 sm:grid-cols-2'}>
			<ListCard list={lists[0]} {links} />
			{#if !compact}<ListCard list={lists[1]} {links} />{/if}
		</div>
	{/if}
	{#if status}<p class="mt-4 text-sm text-base-600 dark:text-base-400" role="status">
			{status}
		</p>{/if}
</div>
