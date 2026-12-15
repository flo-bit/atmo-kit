import type { IconNode } from '@sketchyicons/svelte';
import type { LogoId } from '../logos-data.js';

export type Logo<Id extends LogoId = LogoId> = {
	readonly id: Id;
	readonly name: string;
	/** Original image, or the monochrome image if that's all the source supplies. */
	readonly src: string;
	readonly mono: string;
	readonly hasColor: boolean;
};

// Only used for reviewed, bundled SVGs. Keep each image in its own document so
// gradients, clip paths and filters cannot reference another instance's IDs.
function image(svg: string) {
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

// Use the original 24-unit Sketchyicons paths without the favicon's colored tile.
export function outline(icon: IconNode, width = 2) {
	const paths = icon.map(([, { d }]) => `<path d="${d}"/>`).join('');
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
}

export function mark<Id extends LogoId>(
	id: Id,
	name: string,
	color: string | undefined,
	mono: string | true
): Logo<Id> {
	const original = color && image(color);
	const mask = mono === true ? original : image(mono);
	if (!mask) throw new Error(`Missing monochrome logo: ${id}`);
	return { id, name, src: original || mask, mono: mask, hasColor: !!original };
}
