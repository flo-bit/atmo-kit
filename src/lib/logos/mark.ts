import type { LogoId } from '../logos-data.js';

export type Logo<Id extends LogoId = LogoId> = {
	readonly id: Id;
	readonly name: string;
	/** Original image, or the monochrome image if that's all the source supplies. */
	readonly src: string;
	readonly mono?: string;
	readonly hasColor: boolean;
};

// Only used for reviewed, bundled SVGs. Keep each image in its own document so
// gradients, clip paths and filters cannot reference another instance's IDs.
function image(svg: string) {
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function mark<Id extends LogoId>(
	id: Id,
	name: string,
	color: string | undefined,
	mono?: string | true
): Logo<Id> {
	const original = color && image(color);
	const mask = mono === true ? original : mono && image(mono);
	const src = original || mask;
	if (!src) throw new Error(`Missing logo: ${id}`);
	return { id, name, src, mono: mask, hasColor: !!original };
}
