<script lang="ts">
	// One line of the outline. It opens in place to show its settings.
	import { Icon } from '#lib';
	import { ChevronDown, GripVertical } from '@sketchyicons/svelte';
	import {
		dragReorder,
		iconOf,
		kindOf,
		titleOf,
		type PageEditor,
		type PageNode
	} from '../shared/editor.svelte.js';
	import NodeFields from '../shared/NodeFields.svelte';

	let {
		ed,
		node,
		index,
		list,
		parent
	}: { ed: PageEditor; node: PageNode; index: number; list: PageNode[]; parent?: PageNode } =
		$props();
	let open = $derived(ed.selected === node.id);
	let fixed = $derived(kindOf(node) === 'profile');
</script>

<div
	data-row
	data-outline={node.id}
	class={[
		'min-w-0 rounded-ui',
		open && 'bg-base-50 dark:bg-base-900',
		parent && !open && 'text-base-700 dark:text-base-300'
	]}
>
	<div class="flex items-center">
		<span
			aria-hidden="true"
			class={[
				'grid h-10 w-7 shrink-0 touch-none place-items-center text-base-400 dark:text-base-600',
				fixed ? 'invisible' : 'cursor-grab'
			]}
			onpointerdown={(event) =>
				dragReorder(event, index, (from, to) => ed.move(list, from, to, parent))}
			><Icon img={GripVertical} size={15} /></span
		>
		<button
			type="button"
			aria-expanded={open}
			class="flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-ui pr-2.5 text-left text-[.8125rem]"
			onclick={() => ed.select(open ? null : node.id)}
		>
			<Icon img={iconOf(node)} size={16} class="shrink-0 opacity-70" />
			<span class={['min-w-0 flex-1 truncate', !parent && 'font-medium']}>{titleOf(node)}</span>
			<Icon img={ChevronDown} size={14} class={['opacity-50', open && 'rotate-180']} />
		</button>
	</div>
	{#if open}
		<div class="px-3 pt-1 pb-3"><NodeFields {ed} {node} text styled /></div>
	{/if}
</div>
