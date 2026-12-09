<script lang="ts" module>
	import { UserRound, UserRoundPlus, LogOut } from '@sketchyicons/svelte';
	import Avatar from './Avatar.svelte';
	import Button from './Button.svelte';
	import Menu from './Menu.svelte';
	import MenuItem from './MenuItem.svelte';
	import MenuSeparator from './MenuSeparator.svelte';
	import { cn } from '../utils.js';

	/** Another signed-in account that can be switched to. `did` identifies it; the rest is display only. */
	export type AccountMenuAccount = {
		did: string;
		name?: string;
		handle?: string;
		avatar?: string;
	};
</script>

<script lang="ts">
	let {
		name,
		handle,
		avatar,
		profileHref,
		onprofile,
		onsignout,
		accounts = [],
		onswitch,
		onadd,
		expanded = false,
		open = $bindable(false),
		label = 'Account menu',
		class: className
	}: {
		name: string;
		handle?: string;
		avatar?: string;
		onsignout: () => void;
		/** Other signed-in accounts, without the current one. */
		accounts?: AccountMenuAccount[];
		onswitch?: (did: string) => void;
		/** Shows "Add account" when provided. */
		onadd?: () => void;
		expanded?: boolean;
		open?: boolean;
		label?: string;
		class?: string;
	} & (
		| { profileHref: string; onprofile?: () => void }
		| { profileHref?: undefined; onprofile: () => void }
	) = $props();
</script>

<Menu
	bind:open
	side="top"
	align="start"
	{label}
	data-slot="account-menu"
	class="z-60 w-56 dark:bg-base-925"
>
	{#snippet trigger({ props })}
		<Button
			{...props}
			variant="ghost"
			aria-label={label}
			data-account-menu-trigger
			class={cn(
				'gap-3 p-1.5 data-[state=open]:bg-[color-mix(in_srgb,var(--base-100)_75%,var(--base-200))] dark:data-[state=open]:bg-base-950',
				expanded ? 'w-full justify-start px-2' : 'size-11 max-sm:size-10',
				className
			)}
		>
			<Avatar {name} src={avatar} size={30} aria-hidden="true" />
			{#if expanded}
				<span class="min-w-0 text-left">
					<span class="block truncate text-sm text-base-950 dark:text-base-50">{name}</span>
					{#if handle}<span class="block truncate text-xs text-base-600 dark:text-base-400"
							>@{handle.replace(/^@/, '')}</span
						>{/if}
				</span>
			{/if}
		</Button>
	{/snippet}
	<MenuItem icon={UserRound} href={profileHref} onselect={onprofile}>Go to profile</MenuItem>
	{#if onswitch && accounts.length}
		<MenuSeparator />
		<div role="group" aria-label="Switch account">
			{#each accounts as account (account.did)}
				{@const handle = account.handle?.replace(/^@/, '')}
				{@const title = account.name || handle || account.did}
				<MenuItem
					onselect={() => onswitch(account.did)}
					textValue={title}
					aria-label={`Switch to ${title}`}
					class="py-1.5"
				>
					<Avatar name={title} src={account.avatar} size={20} aria-hidden="true" />
					<span class="min-w-0 text-left">
						<span class="block truncate">{title}</span>
						{#if handle && handle !== title}<span
								class="block truncate text-xs text-base-600 dark:text-base-400">@{handle}</span
							>{/if}
					</span>
				</MenuItem>
			{/each}
		</div>
	{/if}
	{#if onadd}
		{#if !(onswitch && accounts.length)}<MenuSeparator />{/if}
		<MenuItem icon={UserRoundPlus} onselect={onadd}>Add account</MenuItem>
	{/if}
	{#if onadd || (onswitch && accounts.length)}<MenuSeparator />{/if}
	<MenuItem icon={LogOut} onselect={onsignout}>Sign out</MenuItem>
</Menu>
