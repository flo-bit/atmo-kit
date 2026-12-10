/** The parts of react-grid-layout's `core` the grid layout uses (see `grid-layout.js`). */
export interface LayoutItem {
	i: string;
	x: number;
	y: number;
	w: number;
	h: number;
	static?: boolean;
	moved?: boolean;
	[key: string]: unknown;
}
export type Layout = readonly LayoutItem[];
export function collides(a: LayoutItem, b: LayoutItem): boolean;
export function getFirstCollision(layout: Layout, item: LayoutItem): LayoutItem | undefined;
export function correctBounds(layout: LayoutItem[], bounds: { cols: number }): LayoutItem[];
export function moveElement(
	layout: Layout,
	item: LayoutItem,
	x: number | undefined,
	y: number | undefined,
	isUserAction: boolean,
	preventCollision: boolean,
	compactType: 'vertical' | 'horizontal' | null,
	cols: number,
	allowOverlap?: boolean
): LayoutItem[];
export const verticalCompactor: { compact(layout: Layout, cols: number): LayoutItem[] };
