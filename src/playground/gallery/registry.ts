import type { Component } from 'svelte';

type DemoModule = { default: Component<{ name: string; compact?: boolean }> };
type DemoGroup = { names: string[]; load: () => Promise<DemoModule> };

// Explicit rather than derived from the catalog so tests can catch missing examples.
export const demoGroups: DemoGroup[] = [
	{
		names: ['Sticker', 'StickerMaterialPicker', 'BookskySticker', 'StickerPicker'],
		load: () => import('./Stickers.svelte')
	},
	{
		names: ['StickerBook', 'StickerPage', 'StickerPocket'],
		load: () => import('./StickerBooks.svelte')
	},
	{
		names: [
			'Button',
			'IconButton',
			'Icon',
			'Heading',
			'Subheading',
			'Surface',
			'Badge',
			'Avatar',
			'InsetImage',
			'Modal',
			'IconMaker',
			'PalettePicker',
			'PaletteApply',
			'Tabs'
		],
		load: () => import('./Foundation.svelte')
	},
	{
		names: [
			'Input',
			'Textarea',
			'Select',
			'Checkbox',
			'Label',
			'ToggleGroup',
			'ToggleGroupItem',
			'Popover',
			'Menu',
			'MenuItem',
			'MenuSeparator',
			'EmojiPicker',
			'InlineEditor',
			'RichTextEditor',
			'PostComposer',
			'PostComposerDialog',
			'CharRing'
		],
		load: () => import('./Forms.svelte')
	},
	{
		names: ['DatePicker', 'TimePicker', 'DateTimePicker', 'TimezonePicker', 'ImageDropper'],
		load: () => import('./Controls.svelte')
	},
	{
		names: ['IconRail', 'WorkspaceSidebar', 'PullToRefresh', 'AccountMenu'],
		load: () => import('./Navigation.svelte')
	},
	{
		names: ['LoginForm', 'LoginDialog', 'SignupPermissions', 'ActorSearchField', 'RecentAccounts'],
		load: () => import('./Login.svelte')
	},
	{
		names: [
			'UserProfile',
			'RichText',
			'PostContent',
			'NestedComments',
			'LinkCard',
			'ExternalEmbed',
			'LinkEmbed',
			'SocialClientPicker'
		],
		load: () => import('./Social.svelte')
	},
	{
		names: [
			'PhotoGrid',
			'PhotoLightbox',
			'GrainAlbumPicker',
			'GrainAlbumView',
			'SembleCollectionPicker',
			'SembleCollectionView',
			'StreamplacePicker'
		],
		load: () => import('./Media.svelte')
	},
	{
		names: ['NotificationList', 'NotificationSettings', 'NotificationPushToggle'],
		load: () => import('./Notifications.svelte')
	},
	{ names: ['LegalDocument', 'LegalFooter', 'ReportDialog'], load: () => import('./Legal.svelte') },
	{ names: ['DataLabel'], load: () => import('./Data.svelte') },
	{ names: ['PageTitle', 'AtTags'], load: () => import('./Metadata.svelte') },
	{
		names: [
			'EventCard',
			'EventCoverArt',
			'EventView',
			'EventEditor',
			'EventRsvp',
			'EventAttendees',
			'EventComments',
			'StarterPackButton',
			'ConferenceTimetable',
			'VodPlayer',
			'VodTranscript'
		],
		load: () => import('./Events.svelte')
	},
	{
		names: [
			'ArticleCard',
			'ArticleView',
			'ArticleEditor',
			'ArticleCodeBlock',
			'PublicationIcon',
			'PostComments'
		],
		load: () => import('./Articles.svelte')
	},
	{
		names: [
			'GroupAvatar',
			'GroupHeader',
			'GroupRow',
			'GroupJoinButton',
			'GroupTabs',
			'GroupAbout',
			'GroupAboutEditor',
			'GroupTabSettings',
			'GroupMembers',
			'GroupInviteForm',
			'GroupPosts',
			'GroupPostActions',
			'GroupEvents',
			'GroupArticles',
			'GroupGalleries',
			'GroupGalleryEditor'
		],
		load: () => import('./Groups.svelte')
	},
	{
		names: ['PlyrCard'],
		load: () => import('./Plyr.svelte')
	},
	{
		names: ['StreamPlayer', 'StreamChat', 'StreamChatPopups', 'StreamCard', 'VideoCard'],
		load: () => import('./Streamplace.svelte')
	},
	{
		names: [
			'TangledRepoCard',
			'TangledIssueCard',
			'TangledCommitCard',
			'TangledCode',
			'TangledRepoList',
			'TangledActivity'
		],
		load: () => import('./Tangled.svelte')
	},
	{
		names: ['AtmosphereLogo'],
		load: () => import('./Logos.svelte')
	},
	{
		names: ['TilePlayer'],
		load: () => import('./Tiles.svelte')
	},
	{
		names: [
			'Rating',
			'RatingInput',
			'RatingSummary',
			'PosterPlaceholder',
			'PosterCard',
			'PosterGrid',
			'ReviewCard',
			'ListCard'
		],
		load: () => import('./Watch.svelte')
	}
];

export const demos = Object.fromEntries(
	demoGroups.flatMap((group) => group.names.map((name) => [name, group.load]))
);

// These components own viewport layout, document styles, or a public-read service.
// Give them an actual isolated viewport instead of overriding their library CSS.
export const isolatedDemos = new Set([
	'IconRail',
	'WorkspaceSidebar',
	'PullToRefresh',
	'EventView',
	'EventEditor',
	'EventComments',
	'PostComments',
	'ImageDropper',
	'StickerBook'
]);
