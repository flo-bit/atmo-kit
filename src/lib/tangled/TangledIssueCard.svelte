<script lang="ts" module>
	import type { TangledIssue } from './types.js';

	export type TangledIssueCardProps = {
		issue: TangledIssue;
		/** Where the card leads: the issue on Tangled unless given. A path stays in the tab. */
		href?: string;
		class?: string;
	};
</script>

<script lang="ts">
	import {
		CheckCircle,
		CircleDot,
		GitMerge,
		GitPullRequest,
		GitPullRequestClosed,
		MessageCircle
	} from '@sketchyicons/svelte';
	import Icon from '../components/Icon.svelte';
	import { focus, line, muted, recess } from '../styles.js';
	import { cn } from '../utils.js';
	import { isPath, repoLabel, stateLabels } from './format.js';

	let { issue, href, class: className }: TangledIssueCardProps = $props();

	let link = $derived(href ?? issue.url);
	let local = $derived(isPath(link));
	let icon = $derived(
		issue.kind === 'pull'
			? issue.state === 'merged'
				? GitMerge
				: issue.state === 'open'
					? GitPullRequest
					: GitPullRequestClosed
			: issue.state === 'open'
				? CircleDot
				: CheckCircle
	);
	let open = $derived(issue.state === 'open');
</script>

<a
	href={link}
	target={local ? undefined : '_blank'}
	rel={local ? undefined : 'noopener noreferrer'}
	class={cn(
		'flex min-w-0 items-start gap-3 rounded-ui border p-3.5 text-base-950 no-underline transition-colors hover:border-base-400 dark:text-base-50 dark:hover:border-base-700',
		line,
		recess,
		focus,
		className
	)}
>
	<Icon
		img={icon}
		size={18}
		class={cn('mt-0.5 shrink-0', open ? 'text-accent-700 dark:text-accent-300' : muted)}
	/>
	<span class="min-w-0 flex-1">
		<span class="line-clamp-2 text-[15px] leading-snug font-semibold wrap-anywhere"
			>{issue.title}</span
		>
		<span class={cn('mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs', muted)}>
			<span
				class={cn(
					'font-medium',
					open ? 'text-accent-700 dark:text-accent-300' : 'text-base-950 dark:text-base-50'
				)}>{stateLabels[issue.state]}</span
			>
			<span class="truncate">{repoLabel(issue.repo)} #{issue.number}</span>
			<span class="truncate">by {issue.author.handle ?? issue.author.did}</span>
			{#if issue.comments}
				<span class="flex items-center gap-1 tabular-nums">
					<Icon img={MessageCircle} size={13} label="Comments" />{issue.comments}
				</span>
			{/if}
		</span>
	</span>
</a>
