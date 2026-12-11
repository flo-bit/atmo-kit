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

Each kind of content (posts, events, photos, articles, forum, chat) lives in a space of its own. `GroupContentTab` names the ones these components show; `groupTabs(content)` puts them before About and Members. Forum and chat hold atmo forum's and atmo chat's `works.atmo.talk.*` records; Kit has no components for them, so the app renders those panels.

## Components

- `GroupHeader`: picture, name, handle and description, with an `actions` snippet beside the picture and `children` under the description.
- `GroupRow`: a group in a list. `detail` replaces the handle line, `locked` marks a group whose content only members read, `description` shows two lines of it, and `action` puts a button on the right that stays clickable.
- `GroupJoinButton`: by `standing` (`none`, `requested`, `invited`, `member`) and `joinPolicy`: Join, Ask to join (a dialog with the rules and a message for the admins), Invite only, Accept or Decline, and a menu to withdraw a request or leave. It shows nothing when the join policy is unknown and the viewer has no standing. A signed-out viewer is the app's to handle in `onjoin`.
- `GroupTabs`: `Tabs` for the content tabs a group turned on, then About and Members. `labels` overrides a label, e.g. a count of waiting requests.
- `GroupAbout`: the join policy, the website (http and https only) and rules, plus any `facts` the app adds.
- `GroupMembers`: admins first, then members with other roles, with a badge for each role but `member`. `roles` gives role records' display names. `requests` with `onapprove` and `ondeny` shows waiting join requests, and `invites` with `onwithdraw` the invitations still waiting; pass them only to members who may admit or invite. `busy` (a DID) makes that person's buttons wait.
- `GroupInviteForm`: a handle and an optional note. The app resolves the handle and writes the invite in `oninvite`.
- `GroupPosts`, `GroupEvents`, `GroupArticles`: lists of a group's content, built on `NestedComments` (one level, replies link onward; `depth` shows loaded replies), `EventCard` and `ArticleCard`. `GroupArticles` takes `onremove` (and `removable`) for a list whose entries are links members added.
- Pictures in a group's spaces are not on a public CDN: the app serves them itself, to whoever may read the space. Give `GroupPosts` posts whose `embeds` hold `{ type: 'images' }` with addresses on the app's own origin (a path like `/group/…/picture/…` is taken as it is; `postRecordImages(record.embed, src)` builds that embed from a post record), and `GroupEvents` a `mediaUrl` that turns an event's DID and blob into such an address. Without `mediaUrl`, event pictures load from the public CDN, which has none for a space.
- `GroupGalleries`: galleries of photos as a grid, each with its first photo (`cover`, an address the app serves), title, author and count. A gallery's own page is the app's: `PhotoGrid` shows its photos with a lightbox.
- `GroupGalleryEditor`: a gallery's title, description and photos in order, each with alt text; photos are added from files, moved up and down, and removed. `onsave` gets `GroupGalleryValues`: every photo is either `{ id }` (one the gallery had) or `{ file }` (one to upload), in the order wanted. The app shrinks and uploads the files (`compressImage`) and reports progress through the second argument.
- `GroupPostActions`: reply, like and delete buttons for `GroupPosts`' `actions` snippet, for posts that stay in the group instead of linking to another app.

## For admins

Changing a group means writing its records as the group, with a session on the group's own account. The components collect and check the values; the app does the writes in the callbacks and throws an `Error` whose message the form shows.

- `GroupAboutEditor`: name, picture (PNG, JPEG or WebP, up to `maxPictureBytes`), description, website and who can join. `onsave` gets `GroupAboutValues`; `picture` is a `File`, `null` to remove the current one, or undefined to keep it.
- `GroupTabSettings`: a switch per content tab and, for a tab that is on, whether anyone or only members read it. `onchange` gets the wanted `GroupTabSetting`; pass the new `settings` once the space was made, changed or deleted, and `busy` while it is under way. `membersOnly` names tabs that only members ever read, which get no such choice. Forum and chat never get it either: each of their categories and channels sets who reads it.

```svelte
<GroupAboutEditor {group} onsave={saveAbout} oncancel={() => (editing = false)} />
<GroupTabSettings {settings} busy={changing} onchange={setTab} />
<GroupInviteForm oninvite={invite} />
```

`groups-data` has the types and small helpers: `groupJoinPolicyText`, `groupRoleName`, `groupBadgeRoles`, `sortGroupMembers`, `groupTabs`, `isGroupWebsite`. It has no UI imports, so a server load can use it.
