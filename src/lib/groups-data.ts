/**
 * Groups (Atmosphere Groups, `org.atgrp`): the shapes the group components show, and small
 * helpers. No UI imports, no network. Apps read the records (from a group host, an index or
 * fixtures) and pass them in.
 *
 * A group is an account of its own. Its `meta` space holds `org.atgrp.about` (name, picture,
 * description, website) and `org.atgrp.config` (the join policy), and is often public. Its
 * `members` space holds roles, memberships, confirmations and rules, and only members read it.
 * Each kind of content lives in a space of its own.
 */

/** `org.atgrp.config#joinPolicy`. An invitation admits its recipient under any policy. */
export type GroupJoinPolicy = 'open' | 'approval' | 'invite';

/** Content tabs a group can turn on, one space each. About and Members are always there. */
export type GroupContentTab = 'posts' | 'events' | 'photos' | 'articles' | 'forum' | 'chat';
export type GroupTab = GroupContentTab | 'about' | 'members';

export const GROUP_CONTENT_TABS: readonly GroupContentTab[] = [
	'posts',
	'events',
	'photos',
	'articles',
	'forum',
	'chat'
];

export const groupTabLabels: Record<GroupTab, string> = {
	posts: 'Posts',
	events: 'Events',
	photos: 'Photos',
	articles: 'Articles',
	forum: 'Forum',
	chat: 'Chat',
	about: 'About',
	members: 'Members'
};

/** A person, as the group components show them. */
export type GroupPerson = {
	did: string;
	handle?: string;
	/** Display name; the handle is shown when missing. */
	name?: string;
	/** Address of their picture. */
	avatar?: string;
};

/** What `org.atgrp.about` and `org.atgrp.config` say, plus what an app knows about the group. */
export type GroupSummary = {
	/** The group account. */
	did: string;
	handle: string;
	/** `about.displayName`. */
	name: string;
	description?: string;
	/** Address of the group's picture (`about.avatar`). */
	avatar?: string;
	/** `about.website`, http or https only. */
	website?: string;
	/** Missing when the app could not read `config`. */
	joinPolicy?: GroupJoinPolicy;
	/** Only members can count members; missing for everyone else. */
	memberCount?: number;
};

/** A standard.site document shown in a group, with its author. */
export type GroupArticle = {
	uri: string;
	title: string;
	description?: string;
	publishedAt: string;
	author: GroupPerson;
};

/** A gallery of photos in a group, as a list shows it. */
export type GroupGallery = {
	uri: string;
	title: string;
	description?: string;
	createdAt?: string;
	author: GroupPerson;
	photoCount: number;
	/** Its first photo. Left out for a gallery with a content warning, or an empty one. */
	cover?: { src: string; alt?: string };
};

/** A photo in the gallery editor: one the gallery already has (`id`), or a file to add. */
export type GroupGalleryPhotoValue = { alt: string } & (
	{ id: string; file?: undefined } | { file: File; id?: undefined }
);

/** What the gallery editor hands over: the photos in the order wanted. */
export type GroupGalleryValues = {
	title: string;
	description: string;
	photos: GroupGalleryPhotoValue[];
};

/** `org.atgrp.role`, keyed by its ID. */
export type GroupRole = {
	id: string;
	/** Defaults to the ID. */
	name?: string;
	description?: string;
};

/** `org.atgrp.rule`. */
export type GroupRule = { title: string; text: string };

/** An `org.atgrp.membership` (written by the group) and whether the member confirmed it. */
export type GroupMember = {
	person: GroupPerson;
	/** Role IDs. Every member holds `member`. */
	roles: string[];
	joinedAt?: string;
	/** Apps show only members with an `org.atgrp.confirmation` in the roster. */
	confirmed?: boolean;
};

/** A waiting `requestJoin`. Kept privately by the group host, not a record. */
export type GroupJoinRequest = { person: GroupPerson; message?: string; createdAt: string };

/** A waiting `org.atgrp.invite`, as the group's admins see it. */
export type GroupInvite = {
	person: GroupPerson;
	message?: string;
	createdAt: string;
	expiresAt?: string;
	/** The invite record's key, to withdraw it. */
	id: string;
};

/** What an admin can change about a group: `org.atgrp.about` and the join policy. */
export type GroupAboutValues = {
	name: string;
	description: string;
	website: string;
	joinPolicy: GroupJoinPolicy;
	/** A new picture, `null` to remove the current one, undefined to keep it. */
	picture?: File | null;
};

/** One content tab in a group's settings. */
export type GroupTabSetting = {
	tab: GroupContentTab;
	on: boolean;
	/** Anyone can read it, not only members. Unused for forum and chat, whose categories and
	 *  channels each set who reads them. */
	publicRead: boolean;
};

/** The viewer's standing in a group. */
export type GroupStanding =
	| { state: 'none' }
	| { state: 'requested' }
	/** An `org.atgrp.invite` in the viewer's inbox space. */
	| { state: 'invited'; message?: string; expiresAt?: string }
	| { state: 'member'; roles: string[] };

/** Roles every group has by convention; apps may give them affordances or badges. */
export const ADMIN_ROLE = 'admin';
export const MEMBER_ROLE = 'member';

/** How a role is named: its record's display name, else its ID. */
export function groupRoleName(id: string, roles: readonly GroupRole[] = []): string {
	return roles.find((role) => role.id === id)?.name || id;
}

/** Roles worth a badge: all but `member`, which everyone holds. */
export function groupBadgeRoles(member: Pick<GroupMember, 'roles'>): string[] {
	return member.roles.filter((role) => role !== MEMBER_ROLE);
}

/** Admins first, then members with other roles, then everyone else; by name within each. */
export function sortGroupMembers<T extends GroupMember>(members: readonly T[]): T[] {
	const rank = (m: T) => (m.roles.includes(ADMIN_ROLE) ? 0 : groupBadgeRoles(m).length ? 1 : 2);
	const name = (m: T) => m.person.name || m.person.handle || m.person.did;
	return members.toSorted((a, b) => rank(a) - rank(b) || name(a).localeCompare(name(b)));
}

export const GROUP_JOIN_POLICIES: readonly GroupJoinPolicy[] = ['open', 'approval', 'invite'];

/** Pictures a group host takes for `about.avatar`. */
export const GROUP_PICTURE_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp'];

/** A website as `about.website` takes it: http or https, or empty for none. */
export function isGroupWebsite(value: string): boolean {
	if (!value.trim()) return true;
	try {
		const url = new URL(value.trim());
		return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.');
	} catch {
		return false;
	}
}

/** A sentence for a join policy. */
export function groupJoinPolicyText(policy: GroupJoinPolicy): string {
	return {
		open: 'Anyone can join',
		approval: 'Admins approve new members',
		invite: 'By invitation only'
	}[policy];
}

/** The tabs to show, in order: the content tabs given, then About and Members. */
export function groupTabs(content: readonly GroupContentTab[]): GroupTab[] {
	return [...GROUP_CONTENT_TABS.filter((tab) => content.includes(tab)), 'about', 'members'];
}
