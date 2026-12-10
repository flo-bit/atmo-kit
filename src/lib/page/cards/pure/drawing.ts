/**
 * Drawings (Blento's decision 56): the strokes are rendered once into an SVG image. The bytes are
 * deterministic, so the node can hold the blob reference (CID, type, size) before the save uploads
 * exactly these bytes; the PDS then returns the same CID. Moved from `@blento/legacy-migrate`.
 */
import { getStroke } from 'perfect-freehand';
import { blobCid } from '../../editor/core/blob.js';

interface Stroke {
	points: [number, number, number][];
	size?: number;
}

/** Same options as Blento's draw card. */
const options = (size: number) => ({ size, thinning: 0.5, smoothing: 0.5, streamline: 0.5 });
const num = (value: number) => String(Math.round(value * 100) / 100);

function pathOf(outline: number[][]): string {
	if (!outline.length) return '';
	const parts: string[] = ['M', num(outline[0][0]), num(outline[0][1]), 'Q'];
	outline.forEach(([x0, y0], i) => {
		const [x1, y1] = outline[(i + 1) % outline.length];
		parts.push(num(x0), num(y0), num((x0 + x1) / 2), num((y0 + y1) / 2));
	});
	parts.push('Z');
	return parts.join(' ');
}

/** Black strokes on a transparent background; `presentation#image.invertInDark` makes them white. */
export function drawingSvg(strokesJson: string | undefined, viewBox: string | undefined): string {
	let strokes: Stroke[] = [];
	try {
		const parsed = JSON.parse(strokesJson ?? '[]');
		if (Array.isArray(parsed)) strokes = parsed;
	} catch {
		// An unreadable drawing renders empty.
	}
	const box = /^-?\d+(\.\d+)? -?\d+(\.\d+)? \d+(\.\d+)? \d+(\.\d+)?$/.test(viewBox ?? '')
		? viewBox!
		: '0 0 100 100';
	const paths = strokes
		.filter((stroke) => Array.isArray(stroke?.points))
		.map((stroke) => pathOf(getStroke(stroke.points, options(stroke.size ?? 3))))
		.filter(Boolean)
		.map((d) => `<path d="${d}"/>`)
		.join('');
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" fill="#000">${paths}</svg>`;
}

/** The SVG of a drawing and the blob reference it will have once uploaded. */
export function drawingBlob(strokesJson: string | undefined, viewBox: string | undefined) {
	const svg = drawingSvg(strokesJson, viewBox);
	const bytes = new TextEncoder().encode(svg);
	const [, , width, height] = /viewBox="([^"]+)"/.exec(svg)![1].split(' ').map(Number);
	return {
		svg,
		blob: {
			$type: 'blob' as const,
			ref: { $link: blobCid(bytes) },
			mimeType: 'image/svg+xml',
			size: bytes.length
		},
		aspectRatio: { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) }
	};
}
