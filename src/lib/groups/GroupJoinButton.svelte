<script lang="ts">
	import { Check, ChevronDown, LogOut, X, type IconNode } from '@sketchyicons/svelte';
	import Button from '../components/Button.svelte';
	import Icon from '../components/Icon.svelte';
	import Label from '../components/Label.svelte';
	import Modal from '../components/Modal.svelte';
	import Popover from '../components/Popover.svelte';
	import Textarea from '../components/Textarea.svelte';
	import type { GroupJoinPolicy, GroupRule, GroupStanding } from '../groups-data.js';
	import { focus, hoverRecess } from '../styles.js';

	// Joining and leaving, by the viewer's standing and the group's join policy. The app does
	// the work in the callbacks: `requestJoin`, `cancelJoinRequest`, `leaveGroup` on the group
	// host, or asking the viewer to sign in first.
	let {
		name,
		standing,
		joinPolicy,
		rules = [],
		size = 'sm',
		busy = false,
		onjoin,
		oncancel,
		ondecline,
		onleave
	}: {
		/** The group's name, for the request dialog. */
		name: string;
		standing: GroupStanding;
		/** Missing when the app could not read it: no join button then. */
		joinPolicy?: GroupJoinPolicy;
		/** Shown in the request dialog of a group that approves members. */
		rules?: readonly GroupRule[];
		size?: 'sm' | 'md';
		/** A change is under way: the buttons wait. */
		busy?: boolean;
		/** Join or ask to join, with the message for the admins when they approve. */
		onjoin?: (message?: string) => void;
		/** Withdraw a waiting request. */
		oncancel?: () => void;
		/** Turn down an invitation. */
		ondecline?: () => void;
		onleave?: () => void;
	} = $props();

	const uid = $props.id();
	let asking = $state(false);
	let menu = $state(false);
	let message = $state('');
	const item = `flex w-full cursor-pointer items-center gap-2 rounded-ui px-3 py-2 text-left text-sm ${hoverRecess} ${focus}`;

	function start() {
		if (standing.state === 'none' && joinPolicy === 'approval') asking = true;
		else onjoin?.();
	}
</script>

{#snippet menuButton(label: string, action: string, icon: IconNode, run?: () => void)}
	<Popover bind:open={menu} aria-label={label} align="end" class="w-52 p-1">
		{#snippet trigger({ props })}
			<Button {...props} {size} variant="secondary" loading={busy}
				>{label} <Icon img={ChevronDown} size={14} class="opacity-60" /></Button
			>
		{/snippet}
		<button
			type="button"
			class={item}
			onclick={() => {
				menu = false;
				run?.();
			}}><Icon img={icon} size={16} /> {action}</button
		>
	</Popover>
{/snippet}

{#if standing.state === 'member'}
	{@render menuButton('Joined', 'Leave group', LogOut, onleave)}
{:else if standing.state === 'requested'}
	{@render menuButton('Requested', 'Withdraw request', X, oncancel)}
{:else if standing.state === 'invited'}
	<div class="flex gap-2">
		{#if ondecline}<Button {size} variant="secondary" disabled={busy} onclick={ondecline}
				>Decline</Button
			>{/if}
		<Button {size} loading={busy} onclick={() => onjoin?.()}
			><Icon img={Check} size={15} /> Accept</Button
		>
	</div>
{:else if joinPolicy === 'invite'}
	<Button {size} variant="secondary" disabled>Invite only</Button>
{:else if joinPolicy}
	<Button {size} loading={busy} onclick={start}
		>{joinPolicy === 'approval' ? 'Ask to join' : 'Join'}</Button
	>
{/if}

<Modal bind:open={asking} title="Ask to join {name}">
	<form
		class="grid gap-4"
		onsubmit={(event) => {
			event.preventDefault();
			onjoin?.(message.trim() || undefined);
			asking = false;
			message = '';
		}}
	>
		{#if rules.length}
			<ol class="grid list-decimal gap-1 pl-5 text-sm text-base-600 dark:text-base-400">
				{#each rules as rule (rule.title)}<li>{rule.title}</li>{/each}
			</ol>
		{/if}
		<div class="grid gap-1.5">
			<Label for="{uid}-message">Message to the admins (optional)</Label>
			<Textarea id="{uid}-message" bind:value={message} rows={3} maxlength={2000} />
		</div>
		<div class="flex justify-end gap-2">
			<Button variant="secondary" onclick={() => (asking = false)}>Cancel</Button>
			<Button type="submit">Send request</Button>
		</div>
	</form>
</Modal>
