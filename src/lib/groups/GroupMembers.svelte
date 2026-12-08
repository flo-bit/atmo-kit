<script lang="ts">
	import Avatar from '../components/Avatar.svelte';
	import Badge from '../components/Badge.svelte';
	import Button from '../components/Button.svelte';
	import Subheading from '../components/Subheading.svelte';
	import {
		groupBadgeRoles,
		groupRoleName,
		sortGroupMembers,
		type GroupJoinRequest,
		type GroupMember,
		type GroupPerson,
		type GroupRole
	} from '../groups-data.js';
	import { focus, line } from '../styles.js';

	// The roster and, for members who may admit people, the waiting join requests. The members
	// space is members-only, so the app passes `members` only when the viewer may read it;
	// without it, `hidden` says why.
	let {
		members,
		roles = [],
		requests = [],
		hidden = 'Only members see who is in this group.',
		profileUrl,
		onapprove,
		ondeny
	}: {
		/** Undefined when the viewer may not read the roster. */
		members?: readonly GroupMember[];
		/** Role records, for their names. */
		roles?: readonly GroupRole[];
		/** Waiting requests; pass them only to someone who may admit. */
		requests?: readonly GroupJoinRequest[];
		/** Shown instead of the roster when `members` is undefined. */
		hidden?: string;
		/** Where a person links. No link without it. */
		profileUrl?: (person: GroupPerson) => string | undefined;
		/** Admit by writing their membership as the group. */
		onapprove?: (request: GroupJoinRequest) => void;
		/** `denyJoinRequest`. */
		ondeny?: (request: GroupJoinRequest) => void;
	} = $props();

	let sorted = $derived(members ? sortGroupMembers(members) : []);
	const label = (p: GroupPerson) => p.name || p.handle || p.did;
	const when = (iso: string) =>
		new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
</script>

{#snippet person(p: GroupPerson, size = 40)}
	{@const href = profileUrl?.(p)}
	<Avatar name={label(p)} src={p.avatar} {size} />
	<span class="min-w-0 flex-1">
		{#if href}
			<a
				{href}
				class="block truncate rounded-sm text-[15px] leading-snug font-semibold hover:underline {focus}"
				>{label(p)}</a
			>
		{:else}
			<span class="block truncate text-[15px] leading-snug font-semibold">{label(p)}</span>
		{/if}
		{#if p.handle}<span class="block truncate text-sm text-base-600 dark:text-base-400"
				>@{p.handle}</span
			>{/if}
	</span>
{/snippet}

{#if requests.length}
	<section class="pb-6">
		<Subheading class="pb-2">Requests to join</Subheading>
		<ul class="border-t {line}">
			{#each requests as request (request.person.did)}
				<li class="border-b py-3 {line}">
					<div class="flex items-center gap-3">
						{@render person(request.person)}
						<time
							datetime={request.createdAt}
							class="shrink-0 text-sm text-base-600 dark:text-base-400"
							>{when(request.createdAt)}</time
						>
					</div>
					{#if request.message}
						<p class="mt-2 pl-[52px] text-[15px] leading-snug">{request.message}</p>
					{/if}
					{#if onapprove || ondeny}
						<div class="mt-2 flex gap-2 pl-[52px]">
							{#if onapprove}<Button size="sm" onclick={() => onapprove(request)}>Approve</Button
								>{/if}
							{#if ondeny}<Button size="sm" variant="secondary" onclick={() => ondeny(request)}
									>Decline</Button
								>{/if}
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if members}
	{#if requests.length}<Subheading class="pb-2">Members</Subheading>{/if}
	<ul class="border-t {line}">
		{#each sorted as member (member.person.did)}
			<li class="flex items-center gap-3 border-b py-3 {line}">
				{@render person(member.person)}
				{#each groupBadgeRoles(member) as role (role)}
					<Badge variant="outline" class="shrink-0">{groupRoleName(role, roles)}</Badge>
				{/each}
			</li>
		{:else}
			<li class="py-10 text-center text-sm text-base-600 dark:text-base-400">No members yet</li>
		{/each}
	</ul>
{:else}
	<p class="py-10 text-center text-sm text-base-600 dark:text-base-400">{hidden}</p>
{/if}
