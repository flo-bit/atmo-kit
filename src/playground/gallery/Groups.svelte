<script lang="ts">
	import {
		GroupAbout,
		GroupAboutEditor,
		GroupArticles,
		GroupAvatar,
		GroupEvents,
		GroupHeader,
		GroupInviteForm,
		GroupJoinButton,
		GroupMembers,
		GroupPostActions,
		GroupPosts,
		GroupRow,
		GroupTabs,
		GroupTabSettings,
		type GroupContentTab,
		type GroupInvite,
		type GroupJoinRequest,
		type GroupMember,
		type GroupStanding,
		type GroupSummary,
		type GroupTab,
		type GroupTabSetting
	} from '#lib/groups.js';
	import { comments } from '../components/examples.js';
	import { actors, coast, event, forest } from './fixtures.js';
	let { name, compact = false }: { name: string; compact?: boolean } = $props();

	const group: GroupSummary = {
		did: 'did:plc:groupabcdefghijklmnopqrs',
		handle: 'walkers.example.com',
		name: 'Coast Walkers',
		description: 'Long walks along the coast, every other Sunday.',
		avatar: forest,
		website: 'https://example.com/walkers',
		joinPolicy: 'approval',
		memberCount: 42
	};
	const rules = [
		{ title: 'Be kind', text: 'Disagree with ideas, not people.' },
		{ title: 'Leave no trace', text: '' }
	];
	const person = (i: number) => ({
		did: actors[i].did,
		handle: actors[i].handle,
		name: actors[i].displayName,
		avatar: actors[i].avatar
	});
	const members: GroupMember[] = [
		{ person: person(1), roles: ['member'] },
		{ person: person(0), roles: ['member', 'admin'] }
	];
	let requests = $state<GroupJoinRequest[]>([
		{ person: person(1), message: 'I walk there every weekend.', createdAt: '2026-11-30T10:00:00Z' }
	]);
	let standing = $state<GroupStanding>({ state: 'none' });
	const content: GroupContentTab[] = ['posts', 'events', 'articles'];
	let tab = $state<GroupTab>('posts');
	const articles = [
		{
			uri: 'at://demo/site.standard.document/one',
			title: 'The cliff path in winter',
			description: 'What to bring, and where the path is closed.',
			publishedAt: '2026-11-01T09:00:00Z',
			author: person(0)
		}
	];
	const posts = comments.map((post) => ({ ...post, replies: undefined }));
	let invites = $state<GroupInvite[]>([
		{ person: person(2 % actors.length), createdAt: '2026-12-01T10:00:00Z', id: 'invite1' }
	]);
	let settings = $state<GroupTabSetting[]>([
		{ tab: 'posts', on: true, publicRead: true },
		{ tab: 'events', on: true, publicRead: false },
		{ tab: 'articles', on: false, publicRead: false }
	]);
	let saved = $state('');
	let liked = $state(false);
</script>

<div class="w-full">
	{#if name === 'GroupAvatar'}
		<div class="flex items-center gap-3">
			<GroupAvatar name={group.name} src={forest} /><GroupAvatar name="No picture" />
		</div>
	{:else if name === 'GroupHeader'}
		<GroupHeader {group}>
			{#snippet actions()}<GroupJoinButton
					name={group.name}
					{standing}
					joinPolicy={group.joinPolicy}
					onjoin={() => (standing = { state: 'requested' })}
					oncancel={() => (standing = { state: 'none' })}
				/>{/snippet}
			<p class="mt-2 text-sm text-base-600 dark:text-base-400">42 members</p>
		</GroupHeader>
	{:else if name === 'GroupRow'}
		<GroupRow {group} href="#group" detail="42 members" description={!compact} locked />
	{:else if name === 'GroupJoinButton'}
		<div class="flex flex-wrap gap-3">
			<GroupJoinButton
				name={group.name}
				{standing}
				joinPolicy={group.joinPolicy}
				{rules}
				onjoin={() => (standing = { state: 'requested' })}
				oncancel={() => (standing = { state: 'none' })}
				onleave={() => (standing = { state: 'none' })}
			/>
			{#if !compact}
				<GroupJoinButton name={group.name} standing={{ state: 'none' }} joinPolicy="open" />
				<GroupJoinButton name={group.name} standing={{ state: 'invited' }} joinPolicy="invite" />
				<GroupJoinButton name={group.name} standing={{ state: 'none' }} joinPolicy="invite" />
				<GroupJoinButton
					name={group.name}
					standing={{ state: 'member', roles: ['member'] }}
					joinPolicy="open"
				/>
			{/if}
		</div>
	{:else if name === 'GroupTabs'}
		<GroupTabs tabs={content} bind:value={tab} labels={{ members: 'Members (1)' }}>
			{#snippet children(value)}<p class="text-sm">The {value} panel.</p>{/snippet}
		</GroupTabs>
	{:else if name === 'GroupAbout'}
		<GroupAbout {group} {rules} facts={['Anyone can read posts']} />
	{:else if name === 'GroupAboutEditor'}
		<GroupAboutEditor
			{group}
			onsave={(values) => {
				saved = `Saved “${values.name}”`;
			}}
			oncancel={() => (saved = '')}
		/>
		{#if saved}<p role="status" class="mt-3 text-sm">{saved}</p>{/if}
	{:else if name === 'GroupTabSettings'}
		<GroupTabSettings
			{settings}
			onchange={(next) => (settings = settings.map((s) => (s.tab === next.tab ? next : s)))}
		/>
	{:else if name === 'GroupMembers'}
		<GroupMembers
			{members}
			roles={[{ id: 'admin', name: 'Admin' }]}
			requests={compact ? [] : requests}
			invites={compact ? [] : invites}
			onapprove={(r) => (requests = requests.filter((x) => x !== r))}
			ondeny={(r) => (requests = requests.filter((x) => x !== r))}
			onwithdraw={(i) => (invites = invites.filter((x) => x !== i))}
		/>
	{:else if name === 'GroupInviteForm'}
		<GroupInviteForm
			oninvite={(handle) => {
				if (handle === 'nobody.example.com') throw new Error('No account with that handle.');
			}}
		/>
	{:else if name === 'GroupPosts'}
		<GroupPosts posts={compact ? posts.slice(0, 1) : posts} />
	{:else if name === 'GroupPostActions'}
		<GroupPostActions
			likes={liked ? 4 : 3}
			{liked}
			replies={2}
			onreply={() => {}}
			onlike={() => (liked = !liked)}
			ondelete={() => {}}
		/>
	{:else if name === 'GroupEvents'}
		<GroupEvents events={[event]} />
	{:else if name === 'GroupArticles'}
		<GroupArticles
			{articles}
			href={() => '#article'}
			cover={() => (compact ? undefined : coast)}
			onremove={compact ? undefined : () => {}}
		/>
	{/if}
</div>
