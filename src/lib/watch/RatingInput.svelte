<script lang="ts" module>
	export type RatingInputProps = {
		/** 1–10 in half stars; 0 for none. Bindable. */
		value?: number;
		/**
		 * Once per step: from the keyboard, every arrow key picks a value. Set `busy` while
		 * saving one, not `disabled`, which would take the keyboard off the stars.
		 */
		onchange?: (value: number) => void;
		/** Saving: picks are ignored, and the stars keep focus. */
		busy?: boolean;
		disabled?: boolean;
		/** Size of one star. */
		starClass?: string;
	};
</script>

<script lang="ts">
	import { Star } from '@sketchyicons/svelte';
	import Icon from '../components/Icon.svelte';
	import { cn } from '../utils.js';

	let {
		value = $bindable(0),
		onchange = () => {},
		busy = false,
		disabled = false,
		starClass = 'size-9'
	}: RatingInputProps = $props();

	const uid = $props.id();
	let hoverValue = $derived(value);
	let fieldset = $state<HTMLFieldSetElement>();

	function select(input: HTMLInputElement, score: number) {
		if (busy) {
			// The browser checked it already: check the current value again.
			input.checked = false;
			for (const radio of fieldset?.querySelectorAll('input') ?? [])
				if (Number(radio.value) === value) radio.checked = true;
			return;
		}
		value = score;
		hoverValue = score;
		onchange(score);
	}

	function scoreLabel(score: number) {
		const stars = score / 2;
		return `${stars} out of 5 stars`;
	}
</script>

<fieldset
	bind:this={fieldset}
	class="w-fit"
	{disabled}
	aria-busy={busy || undefined}
	onmouseleave={() => (hoverValue = value)}
>
	<legend class="sr-only">Your rating</legend>

	<div class="flex items-center">
		{#each [1, 2, 3, 4, 5] as star (star)}
			{@const fullScore = star * 2}
			{@const fill = hoverValue >= fullScore ? 100 : hoverValue === fullScore - 1 ? 50 : 0}
			<span
				class={cn(
					'relative block shrink-0 rounded-sm has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-1 has-[input:focus-visible]:outline-base-900/70 dark:has-[input:focus-visible]:outline-white/70',
					starClass
				)}
			>
				<Icon
					img={Star}
					class="size-full text-base-500 dark:text-base-400 [&_path]:fill-base-900/5 dark:[&_path]:fill-white/10"
					strokeWidth={1.25}
				/>

				{#if fill > 0}
					<span
						class="pointer-events-none absolute inset-y-0 left-0 overflow-hidden"
						style:width={`${fill}%`}
					>
						<Icon
							img={Star}
							class={cn('max-w-none text-accent-500 [&_path]:fill-current', starClass)}
						/>
					</span>
				{/if}

				{#each [fullScore - 1, fullScore] as score (score)}
					<input
						type="radio"
						name={`rating-${uid}`}
						value={score}
						checked={value === score}
						onchange={(event) => select(event.currentTarget, score)}
						onmouseenter={() => {
							if (!busy) hoverValue = score;
						}}
						class={cn(
							'absolute inset-y-0 z-10 m-0 h-full w-1/2 cursor-pointer appearance-none border-0 bg-transparent p-0 opacity-0 focus:ring-0 disabled:cursor-wait',
							busy && 'cursor-wait',
							score % 2 === 1 ? 'left-0' : 'right-0'
						)}
						aria-label={scoreLabel(score)}
					/>
				{/each}
			</span>
		{/each}
	</div>
</fieldset>
