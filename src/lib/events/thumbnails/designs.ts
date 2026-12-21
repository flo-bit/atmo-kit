export const eventCoverDesigns = [
	'swiss',
	'modular',
	'ticket',
	'editorial',
	'gig',
	'gradient',
	'bold',
	'minimal',
	'geometric',
	'dark',
	'waves',
	'plain'
] as const;
export type EventCoverDesign = (typeof eventCoverDesigns)[number];

export function isCoverDesign(value: string): value is EventCoverDesign {
	return eventCoverDesigns.some((key) => key === value);
}

/** Stable across editor changes and server/client rendering. */
export function hashSeed(s: string): number {
	let h = 2166136261;
	for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
	return h >>> 0;
}

// Even private event images can be public blobs. Never put the name or date
// on a cover without an explicit choice by the host.
export function automaticCover(seed: number): EventCoverDesign {
	return (['modular', 'geometric', 'modular', 'plain'] as const)[seed % 4];
}

const palettes = [
	['#ff4924', '#201521', '#fff2bd'],
	['#2520aa', '#ffdfed', '#ff6138'],
	['#ffcee0', '#871139', '#f83c13'],
	['#29252c', '#ecff59', '#b99aff'],
	['#ffcf30', '#32172b', '#fc5026'],
	['#c4b8ff', '#341284', '#ff552a'],
	['#a8d7ff', '#142452', '#fc493a'],
	['#790a29', '#ffebbe', '#ff8895'],
	['#fff0cc', '#1d2434', '#3050ff']
];

// Paper, ink and a contrasting spot colour. Never interpolate caller CSS.
const accents: Record<string, string[]> = {
	red: palettes[0],
	orange: ['#ff772e', '#321323', '#fff4ba'],
	amber: palettes[4],
	yellow: ['#ffe438', '#131838', '#ff602c'],
	lime: ['#ddfb5d', '#2b2034', '#a885fb'],
	green: ['#9bed88', '#082d28', '#ff7038'],
	emerald: ['#064837', '#d8ffac', '#ff987e'],
	teal: ['#78e6cf', '#122045', '#ff5e39'],
	cyan: ['#87ecff', '#142064', '#ff6033'],
	sky: palettes[6],
	blue: ['#203bcb', '#fff2cc', '#ff713c'],
	indigo: palettes[1],
	violet: palettes[5],
	purple: ['#521694', '#ffe1ec', '#ff8a43'],
	fuchsia: ['#ff98eb', '#441449', '#ff5625'],
	pink: palettes[2],
	rose: palettes[7]
};

export function coverPalette(seed: number, design: EventCoverDesign, accent?: string) {
	if (accent && Object.hasOwn(accents, accent)) return accents[accent];
	return palettes[((seed >>> 16) + eventCoverDesigns.indexOf(design) * 2) % palettes.length];
}
