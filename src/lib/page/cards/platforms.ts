/**
 * Social icon platforms: how a URL is recognised and the brand colour of each (Blento's
 * `BigSocialCard`, recorded). Pure data.
 */

/** Brand colours, six hex digits, by platform. */
export const PLATFORM_HEX: Readonly<Record<string, string>> = {
	instagram: 'FF0069',
	facebook: '0866FF',
	twitter: '000000',
	x: '000000',
	youtube: 'FF0000',
	tiktok: '000000',
	bluesky: '1185FE',
	threads: '000000',
	snapchat: 'FFFC00',
	pinterest: 'BD081C',
	twitch: '9146FF',
	discord: '5865F2',
	github: '181717',
	spotify: '1ED760',
	reddit: 'FF4500',
	whatsapp: '25D366',
	telegram: '26A5E4',
	mastodon: '6364FF',
	behance: '1769FF',
	dribbble: 'EA4C89',
	medium: '000000',
	devto: '0A0A0A',
	hashnode: '2962FF',
	linkedin: '0A66C2',
	germ: '7EE35A',
	mail: '0a0a0a',
	patreon: '000000',
	kofi: 'FF6433',
	buymeacoffee: 'FFDD00',
	substack: 'FF6719',
	soundcloud: 'FF5500',
	bandcamp: '408294',
	applepodcasts: '9933CC',
	figma: 'F24E1E',
	notion: '000000',
	signal: '3B45FD',
	wechat: '07C160',
	line: '00C300',
	ao3: '990000',
	kickstarter: '05CE78',
	gumroad: 'FF90E8',
	tangled: 'F9FAFB',
	npmx: '0A0A0A',
	blacksky: '080B0B',
	roomy: 'FFFFFF'
};

/** URL patterns, tried in this order. */
const PATTERNS: [string, RegExp][] = [
	['instagram', /(?:instagram\.com|instagr\.am)/i],
	['facebook', /(?:facebook\.com|fb\.com|fb\.me)/i],
	['twitter', /(?:twitter\.com)/i],
	['x', /(?:x\.com)/i],
	['youtube', /(?:youtube\.com|youtu\.be)/i],
	['tiktok', /(?:tiktok\.com)/i],
	['linkedin', /(?:linkedin\.com)/i],
	['bluesky', /(?:bsky\.app|bsky\.social)/i],
	['threads', /(?:threads\.com|threads\.net)/i],
	['snapchat', /(?:snapchat\.com)/i],
	['pinterest', /(?:pinterest\.com|pin\.it)/i],
	['twitch', /(?:twitch\.tv)/i],
	['discord', /(?:discord\.gg|discord\.com)/i],
	['github', /(?:github\.com)/i],
	['spotify', /(?:spotify\.com|open\.spotify\.com)/i],
	['reddit', /(?:reddit\.com)/i],
	['whatsapp', /(?:whatsapp\.com|wa\.me)/i],
	['telegram', /(?:t\.me|telegram\.org)/i],
	['mastodon', /(?:mastodon\.social|mastodon\.online|mstdn\.social)/i],
	['behance', /(?:behance\.net)/i],
	['dribbble', /(?:dribbble\.com)/i],
	['medium', /(?:medium\.com)/i],
	['devto', /(?:dev\.to)/i],
	['hashnode', /(?:hashnode\.com)/i],
	['patreon', /(?:patreon\.com)/i],
	['kofi', /(?:ko-fi\.com|kofi\.com)/i],
	['buymeacoffee', /(?:buymeacoffee\.com)/i],
	['substack', /(?:substack\.com)/i],
	['soundcloud', /(?:soundcloud\.com)/i],
	['bandcamp', /(?:bandcamp\.com)/i],
	['applepodcasts', /(?:podcasts\.apple\.com)/i],
	['googlepodcasts', /(?:podcasts\.google\.com)/i],
	['figma', /(?:figma\.com)/i],
	['notion', /(?:notion\.so)/i],
	['slack', /(?:slack\.com)/i],
	['signal', /(?:signal\.org|signal\.me)/i],
	['wechat', /(?:wechat\.com|weixin\.qq\.com)/i],
	['line', /(?:line\.me)/i],
	['skype', /(?:skype\.com)/i],
	['ao3', /(?:archiveofourown\.org)/i],
	['kickstarter', /(?:kickstarter\.com)/i],
	['gumroad', /(?:gumroad\.com)/i],
	['germ', /(?:ger\.mx)/i],
	['tangled', /(?:tangled\.org)/i],
	['mail', /(?:mailto:)/i],
	['npmx', /(?:npmx\.dev)/i],
	['roomy', /(?:roomy\.space)/i],
	['blacksky', /(?:blacksky\.community)/i]
];

/** The platform a URL belongs to, when it has a brand colour here. */
export function detectPlatform(url: string): string | null {
	for (const [platform, pattern] of PATTERNS) {
		if (pattern.test(url) && PLATFORM_HEX[platform]) return platform;
	}
	return null;
}

export const platformHex = (platform: string): string | undefined => PLATFORM_HEX[platform];
