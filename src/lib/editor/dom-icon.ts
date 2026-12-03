import type { IconNode } from '@sketchyicons/svelte';

/** An icon as an SVG element, for node views built without Svelte. */
export function iconElement(icon: IconNode, size: number): SVGElement {
	const namespace = 'http://www.w3.org/2000/svg';
	const svg = document.createElementNS(namespace, 'svg');
	const attributes = {
		viewBox: '0 0 24 24',
		width: size,
		height: size,
		fill: 'none',
		stroke: 'currentColor',
		'stroke-width': 1.75,
		'stroke-linecap': 'round',
		'stroke-linejoin': 'round',
		'aria-hidden': 'true'
	};
	for (const [name, value] of Object.entries(attributes)) svg.setAttribute(name, String(value));
	for (const [, drawn] of icon) {
		const path = document.createElementNS(namespace, 'path');
		path.setAttribute('d', String(drawn.d));
		path.setAttribute('fill', String(drawn.fill ?? 'none'));
		svg.append(path);
	}
	return svg;
}
