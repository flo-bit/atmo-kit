<script lang="ts" module>
	import type { TangledActivityMonth } from './types.js';

	export type TangledActivityProps = {
		/** E.g. `(await getActivity(did)).months`, newest first. Months without activity are left out. */
		months: readonly TangledActivityMonth[];
		/** Repositories shown by commits per month, busiest first. */
		repos?: number;
		/** Issues and pull requests shown per month, each. */
		items?: number;
		class?: string;
	};
</script>

<script lang="ts">
	import {
		CheckCircle,
		CircleDot,
		GitMerge,
		GitPullRequest,
		GitPullRequestClosed
	} from '@sketchyicons/svelte';
	import Icon from '../components/Icon.svelte';
	import { focus, line, muted } from '../styles.js';
	import { cn } from '../utils.js';
	import { formatCount, monthLabel, repoLabel, stateLabels } from './format.js';
	import type { TangledActivityItem, TangledRepoRef } from './types.js';

	let { months, repos = 3, items = 3, class: className }: TangledActivityProps = $props();

	let shown = $derived(
		months.filter(
			(month) => month.commits || month.repos.length || month.issues.length || month.pulls.length
		)
	);
	const plural = (count: number, one: string, many = `${one}s`) =>
		`${formatCount(count)} ${count === 1 ? one : many}`;
	const iconOf = (item: TangledActivityItem, kind: 'issue' | 'pull') =>
		kind === 'pull'
			? item.state === 'merged'
				? GitMerge
				: item.state === 'open'
					? GitPullRequest
					: GitPullRequestClosed
			: item.state === 'open'
				? CircleDot
				: CheckCircle;
	const linkClass = cn('rounded hover:underline', focus);
</script>

{#snippet repoLink(repo: TangledRepoRef)}<a
		href={repo.url}
		target="_blank"
		rel="noopener noreferrer"
		class={cn(
			'underline decoration-base-400 underline-offset-2 hover:decoration-current dark:decoration-base-600',
			linkClass
		)}>{repo.name}</a
	>{/snippet}

{#snippet opened(list: TangledActivityItem[], kind: 'issue' | 'pull')}
	{#if list.length}
		<li>
			<p>
				Opened {plural(list.length, kind === 'issue' ? 'issue' : 'pull request')}
			</p>
			<ul class="mt-1.5 space-y-1.5">
				{#each list.slice(0, items) as item (item.uri)}
					<li class="flex min-w-0 items-start gap-2">
						<Icon
							img={iconOf(item, kind)}
							size={15}
							label={stateLabels[item.state]}
							class={cn(
								'mt-0.5 shrink-0',
								item.state === 'open' ? 'text-accent-700 dark:text-accent-300' : muted
							)}
						/>
						<span class="min-w-0">
							<a
								href={item.url}
								target="_blank"
								rel="noopener noreferrer"
								class={cn('line-clamp-2 wrap-anywhere', linkClass)}>{item.title}</a
							>
							<span class={cn('block truncate text-xs', muted)}>{repoLabel(item.repo)}</span>
						</span>
					</li>
				{/each}
			</ul>
			{#if list.length > items}<p class={cn('mt-1 text-xs', muted)}>
					and {formatCount(list.length - items)} more
				</p>{/if}
		</li>
	{/if}
{/snippet}

{#if shown.length}
	<ol class={cn('min-w-0 space-y-6', className)}>
		{#each shown as month (month.start)}
			{@const busiest = month.commitRepos.slice(0, repos)}
			{@const most = Math.max(1, ...busiest.map((entry) => entry.commits))}
			{@const created = month.repos.filter((entry) => entry.kind === 'created')}
			{@const forked = month.repos.filter((entry) => entry.kind === 'forked')}
			<li class="min-w-0">
				<p class="text-sm font-semibold">{monthLabel(month.start)}</p>
				<ul class={cn('mt-2 space-y-3 border-l pl-4 text-sm', line)}>
					{#if month.commits}
						<li>
							<p>
								{plural(month.commits, 'commit')} in {plural(
									month.commitRepoCount,
									'repository',
									'repositories'
								)}
							</p>
							{#if busiest.length}
								<ul
									class="mt-1.5 grid max-w-xl grid-cols-[minmax(0,10rem)_1fr_auto] gap-x-3 gap-y-1 text-xs"
								>
									{#each busiest as entry (entry.repo.url)}
										<li class="col-span-3 grid grid-cols-subgrid items-center">
											<a
												href={entry.repo.url}
												target="_blank"
												rel="noopener noreferrer"
												class={cn('truncate', linkClass)}>{repoLabel(entry.repo)}</a
											>
											<span
												class="h-1.5 rounded-full bg-base-200 dark:bg-base-800"
												aria-hidden="true"
											>
												<span
													class="block h-full rounded-full bg-base-400 dark:bg-base-500"
													style:width="{(entry.commits / most) * 100}%"
												></span>
											</span>
											<span class={cn('text-right tabular-nums', muted)}
												>{plural(entry.commits, 'commit')}</span
											>
										</li>
									{/each}
								</ul>
							{/if}
						</li>
					{/if}
					{#if created.length}
						<li>
							Created {#each created as entry, index (entry.repo.url)}{index
									? ', '
									: ''}{@render repoLink(entry.repo)}{/each}
						</li>
					{/if}
					{#if forked.length}
						<li>
							Forked {#each forked as entry, index (entry.repo.url)}{index
									? ', '
									: ''}{@render repoLink(entry.repo)}{/each}
						</li>
					{/if}
					{@render opened(month.issues, 'issue')}
					{@render opened(month.pulls, 'pull')}
				</ul>
			</li>
		{/each}
	</ol>
{/if}
