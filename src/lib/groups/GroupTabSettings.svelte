<script lang="ts">
	import Checkbox from '../components/Checkbox.svelte';
	import { groupTabLabels, type GroupContentTab, type GroupTabSetting } from '../groups-data.js';
	import { line } from '../styles.js';

	// For admins: which content tabs the group has, and whether anyone or only members read
	// each. Turning one on makes its space and turning it off deletes it, so the app does that
	// in `onchange` and passes the new `settings` once it worked. `busy` names the tab being
	// changed; its controls wait.
	let {
		settings,
		busy,
		descriptions = {
			posts: 'Short posts that stay in the group.',
			events: 'Events members plan, with RSVPs.',
			articles: 'Links to articles members recommend.'
		},
		onchange
	}: {
		settings: readonly GroupTabSetting[];
		busy?: GroupContentTab;
		descriptions?: Partial<Record<GroupContentTab, string>>;
		onchange: (next: GroupTabSetting) => void;
	} = $props();
	const uid = $props.id();
</script>

<ul class="border-t {line}">
	{#each settings as setting (setting.tab)}
		{@const waiting = busy === setting.tab}
		<li class="border-b py-3 {line}" aria-busy={waiting}>
			<label class="flex cursor-pointer items-start gap-3">
				<Checkbox
					class="mt-0.5"
					checked={setting.on}
					disabled={!!busy}
					aria-describedby="{uid}-{setting.tab}"
					onchange={(event) =>
						onchange({ ...setting, on: (event.currentTarget as HTMLInputElement).checked })}
				/>
				<span class="min-w-0 flex-1">
					<span class="block text-[15px] leading-snug font-medium"
						>{groupTabLabels[setting.tab]}</span
					>
					<span id="{uid}-{setting.tab}" class="block text-sm text-base-600 dark:text-base-400"
						>{descriptions[setting.tab]}</span
					>
				</span>
			</label>
			{#if setting.on}
				<label class="mt-2 ml-[30px] flex cursor-pointer items-center gap-2.5 text-sm">
					<Checkbox
						checked={setting.publicRead}
						disabled={!!busy}
						onchange={(event) =>
							onchange({
								...setting,
								publicRead: (event.currentTarget as HTMLInputElement).checked
							})}
					/>
					Anyone can read, not only members
				</label>
			{/if}
		</li>
	{/each}
</ul>
