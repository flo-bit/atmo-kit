export type PlyrLink = {
	kind: 'track' | 'album' | 'playlist' | 'artist';
	href: string;
	embed?: string;
	uri?: string;
	legacyId?: string;
	actor?: string;
};

const site = 'https://plyr.fm';
const prefixes = { track: 'trk', album: 'alb', playlist: 'pls' };

// The appview's short ids encode a PLC DID and record key. Older opaque ids
// and pre-migration collection links are left to the provider's embed.
export function parsePlyrLink(input: string): PlyrLink | null {
	let url: URL;
	try {
		url = new URL(input);
	} catch {
		return null;
	}
	if (url.origin !== site || url.username || url.password) return null;
	const path = url.pathname.replace(/\/$/, '');
	const artist = /^\/u\/([a-zA-Z0-9.:-]+)$/.exec(path);
	if (artist) return { kind: 'artist', actor: artist[1], href: site + path };
	// Page cards store a legacy /embed/album/{actor}/{slug} without /embed.
	const old = /^\/(?:u\/([^/]+)\/album|(?:embed\/)?album\/([^/]+))\/([^/]+)$/.exec(path);
	if (old) {
		const actor = old[1] ?? old[2];
		return {
			kind: 'album',
			href: `${site}/u/${actor}/album/${old[3]}`,
			embed: `${site}/embed/album/${actor}/${old[3]}`
		};
	}
	const match = /^\/(?:embed\/)?(track|album|playlist)\/([\w.~-]{1,1024})$/i.exec(path);
	if (!match) return null;
	const kind = match[1].toLowerCase() as keyof typeof prefixes;
	const id = match[2];
	const link = { kind, href: `${site}/${kind}/${id}`, embed: `${site}/embed/${kind}/${id}` };
	if (kind === 'track' && /^\d+$/.test(id))
		return id.startsWith('0') ? link : { ...link, legacyId: id };
	if (kind === 'playlist' && /^[a-f0-9-]+$/i.test(id)) return link;
	if (!id.startsWith(prefixes[kind] + '_')) return null;
	const compact = /^([a-z2-7]{24})\.([\w.~-]{1,512})$/.exec(id.slice(4));
	if (!compact || compact[2] === '.' || compact[2] === '..') return link;
	return {
		...link,
		uri: `at://did:plc:${compact[1]}/fm.plyr.${kind === 'track' ? 'track' : 'list'}/${compact[2]}`
	};
}
