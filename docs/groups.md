# Groups

Components for [Atmosphere Groups](https://github.com/bluesky-social/atmospheregroups-spec) (`org.atgrp`): a group's page and lists of groups. They only show what they are given. The app reads the group host, decides what the viewer may see, and does joining, leaving and admitting in callbacks.

```svelte
<script lang="ts">
	import {
		GroupAbout,
		GroupHeader,
		GroupJoinButton,
		GroupMembers,
		GroupPosts,
		GroupTabs
	} from '@atmo-dev/kit/groups';
	let { data } = $props();
	let tab = $state(data.tab);
</script>

<GroupHeader group={data.group}>
	{#snippet actions()}
		<GroupJoinButton
			name={data.group.name}
			standing={data.standing}
			joinPolicy={data.group.joinPolicy}
			onjoin={join}
			onleave={leave}
		/>
	{/snippet}
</GroupHeader>

<GroupTabs tabs={data.tabs} bind:value={tab}>
	{#snippet children(value)}
		{#if value === 'posts'}<GroupPosts posts={data.posts} />
		{:else if value === 'about'}<GroupAbout group={data.group} rules={data.rules} />
		{:else if value === 'members'}<GroupMembers members={data.members} />{/if}
	{/snippet}
</GroupTabs>
```

## What a group is

A group is an account of its own on a group host. Two spaces always exist:

- **meta** (`org.atgrp.meta/self`): `org.atgrp.about` (name, picture, description, website) and `org.atgrp.config` (`joinPolicy`). Often readable by anyone. `GroupSummary` holds what it says.
- **members** (`org.atgrp.members/self`): roles, memberships, the members' confirmations, rules, and the index of the group's other spaces. Only members read it. So for everyone else, pass no `members` to `GroupMembers` (it says the roster is for members) and no `rules` to `GroupAbout`. `memberCount` is likewise known only to members.

Each kind of content (posts, events, articles) lives in a space of its own. `GroupContentTab` names the ones these components show; `groupTabs(content)` puts them before About and Members.

## Components

- `GroupHeader`: picture, name, handle and description, with an `actions` snippet beside the picture and `children` under the description.
- `GroupRow`: a group in a list. `detail` replaces the handle line, `locked` marks a group whose content only members read, `description` shows two lines of it, and `action` puts a button on the right that stays clickable.
- `GroupJoinButton`: by `standing` (`none`, `requested`, `invited`, `member`) and `joinPolicy`: Join, Ask to join (a dialog with the rules and a message for the admins), Invite only, Accept or Decline, and a menu to withdraw a request or leave. It shows nothing when the join policy is unknown and the viewer has no standing. A signed-out viewer is the app's to handle in `onjoin`.
- `GroupTabs`: `Tabs` for the content tabs a group turned on, then About and Members. `labels` overrides a label, e.g. a count of waiting requests.
- `GroupAbout`: the join policy, the website (http and https only) and rules, plus any `facts` the app adds.
- `GroupMembers`: admins first, then members with other roles, with a badge for each role but `member`. `roles` gives role records' display names. `requests` with `onapprove` and `ondeny` shows waiting join requests; pass them only to members who may admit.
- `GroupPosts`, `GroupEvents`, `GroupArticles`: lists of a group's content, built on `NestedComments` (one level, replies link onward), `EventCard` and `ArticleCard`.

`groups-data` has the types and small helpers: `groupJoinPolicyText`, `groupRoleName`, `groupBadgeRoles`, `sortGroupMembers`, `groupTabs`. It has no UI imports, so a server load can use it.
