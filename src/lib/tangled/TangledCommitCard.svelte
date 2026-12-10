<script lang="ts" module>
	import type { TangledCommit } from './types.js';

	export type TangledCommitCardProps = {
		commit: TangledCommit;
		/** Where the card leads: the commit on Tangled unless given. A path stays in the tab. */
		href?: string;
		class?: string;
	};
</script>

<script lang="ts">
	import { GitCommitHorizontal } from '@sketchyicons/svelte';
	import Icon from '../components/Icon.svelte';
	import { focus, line, muted, recess } from '../styles.js';
	import { cn } from '../utils.js';
	import { isPath, repoLabel } from './format.js';

	let { commit, href, class: className }: TangledCommitCardProps = $props();

	let link = $derived(href ?? commit.url);
	let local = $derived(isPath(link));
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
	<Icon img={GitCommitHorizontal} size={18} class={cn('mt-0.5 shrink-0', muted)} />
	<span class="min-w-0 flex-1">
		<span class="line-clamp-2 text-[15px] leading-snug font-semibold wrap-anywhere"
			>{commit.subject || commit.sha.slice(0, 7)}</span
		>
		<span class={cn('mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs', muted)}>
			<span class="truncate">{repoLabel(commit.repo)}</span>
			<code class="font-mono">{commit.sha.slice(0, 7)}</code>
			<span class="truncate">by {commit.author.name}</span>
		</span>
	</span>
</a>
