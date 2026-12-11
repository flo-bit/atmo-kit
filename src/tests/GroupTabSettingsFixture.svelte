<script lang="ts">
	import GroupTabSettings from '../lib/groups/GroupTabSettings.svelte';
	import type { GroupTabSetting } from '../lib/groups-data.js';
	let settings = $state<GroupTabSetting[]>([
		{ tab: 'posts', on: false, publicRead: false },
		{ tab: 'forum', on: false, publicRead: false }
	]);
</script>

<GroupTabSettings
	{settings}
	onchange={(next) => (settings = settings.map((s) => (s.tab === next.tab ? next : s)))}
/>
