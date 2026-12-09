<script lang="ts" module>
	import type { IconNode } from '@sketchyicons/svelte';
	import type { Snippet } from 'svelte';

	export type MenuItemProps = {
		/** Shown before the label. */
		icon?: IconNode;
		/** Deleting, leaving, signing out of something that cannot be undone. */
		destructive?: boolean;
		disabled?: boolean;
		/** Makes the item a link. `onselect` still runs. */
		href?: string;
		/** Runs when the item is chosen; the menu closes after it. */
		onselect?: () => void;
		/** For typeahead when the label is not plain text. */
		textValue?: string;
		'aria-label'?: string;
		class?: string;
		/** The label, or richer content such as an avatar and a name. */
		children: Snippet;
	};
</script>

<script lang="ts">
	import { DropdownMenu } from 'bits-ui';
	import Icon from './Icon.svelte';
	import { cn } from '../utils.js';
	import { focus } from '../styles.js';

	let {
		icon,
		destructive = false,
		disabled = false,
		href,
		onselect,
		textValue,
		'aria-label': ariaLabel,
		class: className,
		children
	}: MenuItemProps = $props();

	const classes = $derived(
		cn(
			// The look of AccountMenu's items before this component: a ghost button, full width.
			'flex min-h-11 w-full cursor-pointer touch-manipulation items-center gap-3 rounded-(--atmo-radius-button) border border-transparent px-3 py-2 text-left text-sm leading-snug font-medium no-underline outline-none select-none [&_svg]:shrink-0',
			focus,
			'transition-colors duration-(--atmo-duration) motion-reduce:transition-none',
			'data-highlighted:bg-[color-mix(in_srgb,var(--base-100)_75%,var(--base-200))] dark:data-highlighted:bg-base-950',
			'data-disabled:cursor-default data-disabled:opacity-45',
			destructive ? 'text-red-700 dark:text-red-400' : 'text-base-950 dark:text-base-50',
			className
		)
	);
</script>

<DropdownMenu.Item {disabled} onSelect={() => onselect?.()} {textValue}>
	{#snippet child({ props })}
		{#if href !== undefined && !disabled}
			<a {...props} {href} aria-label={ariaLabel} class={classes}>
				{#if icon}<Icon
						img={icon}
						size={20}
						class={destructive ? undefined : 'text-base-600 dark:text-base-400'}
					/>{/if}{@render children()}
			</a>
		{:else}
			<button {...props} type="button" aria-label={ariaLabel} class={classes}>
				{#if icon}<Icon
						img={icon}
						size={20}
						class={destructive ? undefined : 'text-base-600 dark:text-base-400'}
					/>{/if}{@render children()}
			</button>
		{/if}
	{/snippet}
</DropdownMenu.Item>
