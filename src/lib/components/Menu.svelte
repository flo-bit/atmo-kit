<script lang="ts" module>
	import type { DropdownMenu } from 'bits-ui';
	import type { Snippet } from 'svelte';

	export type MenuProps = Omit<DropdownMenu.ContentProps, 'children' | 'child'> & {
		open?: boolean;
		/** The button that opens the menu: spread `props` on it, as with `Popover`. */
		trigger: Snippet<[{ props: Record<string, unknown> }]>;
		/** `MenuItem`s and `MenuSeparator`s. */
		children?: Snippet;
		/** The menu's accessible name. */
		label?: string;
	};
</script>

<script lang="ts">
	import { DropdownMenu as Primitive } from 'bits-ui';
	import { cn } from '../utils.js';
	import { readTheme, observeTheme } from '../theme.js';

	let {
		open = $bindable(false),
		trigger,
		children,
		label,
		class: className,
		style,
		sideOffset = 8,
		collisionPadding = 12,
		loop = true,
		...rest
	}: MenuProps = $props();
	let origin = $state<HTMLSpanElement>();
	let inherited = $state('');
	$effect(() => {
		if (!open || !origin) return;
		const sync = () => (inherited = readTheme(origin!));
		sync();
		return observeTheme(origin, sync);
	});
</script>

<span hidden bind:this={origin} class="atmo-theme"></span>
<Primitive.Root bind:open>
	<Primitive.Trigger
		>{#snippet child({ props })}{@render trigger({ props })}{/snippet}</Primitive.Trigger
	>
	<Primitive.Portal>
		<Primitive.Content
			data-slot="menu"
			{...rest}
			{sideOffset}
			{collisionPadding}
			{loop}
			aria-label={label ?? rest['aria-label']}
			style={[inherited, style].filter(Boolean).join(';')}
			class={cn(
				'z-50 max-w-[calc(100vw-1.5rem)] min-w-44 rounded-panel border border-base-300 bg-base-50 p-1.5 font-sans text-base-950 outline-none dark:border-[color-mix(in_srgb,var(--base-800)_80%,var(--base-950))] dark:bg-base-900 dark:text-base-50',
				className
			)}
		>
			{@render children?.()}
		</Primitive.Content>
	</Primitive.Portal>
</Primitive.Root>
