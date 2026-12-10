<script lang="ts" module>
	import type { RecordWriter, TangledRepo } from './types.js';

	export type TangledRepoCardProps = {
		repo: TangledRepo;
		/** Where the card leads: the repository on Tangled unless given. A path stays in the tab. */
		href?: string;
		/** Show the owner's picture and handle. Leave out on the owner's own list. */
		owner?: boolean;
		/** Leave out the description. */
		compact?: boolean;
		/**
		 * With `viewer`, adds a Star button that writes `org.tangled.feed.star` records with it.
		 * Leave both out while nobody is signed in.
		 */
		write?: RecordWriter;
		/** The signed-in account's DID. The Star button needs it to know an earlier star. */
		viewer?: string;
		/** For looking up the viewer's star. */
		fetch?: typeof fetch;
		class?: string;
	};
</script>

<script lang="ts">
	import { CircleDot, GitFork, GitPullRequest, Star } from '@sketchyicons/svelte';
	import Avatar from '../components/Avatar.svelte';
	import Icon from '../components/Icon.svelte';
	import { line, muted, recess } from '../styles.js';
	import { cn } from '../utils.js';
	import { formatCount, isPath } from './format.js';
	import StarButton from './StarButton.svelte';

	let {
		repo,
		href,
		owner = true,
		compact = false,
		write,
		viewer,
		fetch: read,
		class: className
	}: TangledRepoCardProps = $props();

	let starring = $derived(!!write && !!viewer);
	let link = $derived(href ?? repo.url);
	let local = $derived(isPath(link));
	let handle = $derived(repo.owner.handle ?? repo.owner.did);
	let source = $derived.by(() => {
		const from = repo.source;
		if (!from) return undefined;
		if (from.kind === 'external')
			return from.url
				? from.url.replace(/^[a-z]+:\/\//i, '').replace(/\.git$/, '')
				: 'another repository';
		return from.name && from.owner
			? `${from.owner.handle ?? from.owner.did}/${from.name}`
			: 'another repository';
	});
	let stats = $derived(
		[
			{ icon: Star, label: 'Stars', value: starring ? undefined : repo.stars },
			{ icon: GitFork, label: 'Forks', value: repo.forks },
			{ icon: CircleDot, label: 'Open issues', value: repo.issues },
			{ icon: GitPullRequest, label: 'Open pull requests', value: repo.pulls }
		].filter((stat) => !!stat.value)
	);
</script>

<article
	class={cn(
		'relative flex min-w-0 flex-col gap-2 rounded-ui border p-3.5 text-base-950 transition-colors hover:border-base-400 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-3 has-[a:focus-visible]:outline-accent-700 dark:text-base-50 dark:hover:border-base-700 dark:has-[a:focus-visible]:outline-accent-300',
		line,
		recess,
		className
	)}
>
	<div class="flex items-start gap-3">
		{#if owner}<Avatar name={handle} src={repo.owner.avatar} size={36} />{/if}
		<div class="min-w-0 flex-1">
			<a
				href={link}
				target={local ? undefined : '_blank'}
				rel={local ? undefined : 'noopener noreferrer'}
				class="block truncate text-[15px] leading-snug font-semibold outline-none after:absolute after:inset-0 after:rounded-[inherit]"
			>
				{#if owner}<span class={cn('font-normal', muted)}>{handle}/</span>{/if}{repo.name}
			</a>
			{#if source}<p class={cn('truncate text-xs', muted)}>Forked from {source}</p>{/if}
		</div>
		{#if write && viewer}
			<StarButton
				repo={repo.did}
				count={repo.stars}
				{write}
				{viewer}
				fetch={read}
				class="relative z-10"
			/>
		{/if}
	</div>
	{#if repo.description && !compact}
		<p class="line-clamp-2 text-sm leading-snug wrap-anywhere">{repo.description}</p>
	{/if}
	{#if repo.language || stats.length}
		<ul class={cn('flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs', muted)}>
			{#if repo.language}<li>{repo.language}</li>{/if}
			{#each stats as stat (stat.label)}
				<li class="flex items-center gap-1 tabular-nums">
					<Icon img={stat.icon} size={13} label={stat.label} />{formatCount(stat.value!)}
				</li>
			{/each}
		</ul>
	{/if}
</article>
