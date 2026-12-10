/**
 * A new site, and what a site uses (spec §5): `blankDocument` (Blento's `emptyDoc`), and
 * `capabilities(doc)`, the progressive-disclosure state derived from the records themselves.
 */
import { toColor } from '../../../format/color.js';
import type { PageDocument, PageNode, StoredPage } from '../../../types/records.js';
import { isBlank } from './draft.js';
import { isBentoGrid, profileNode } from './tree.js';
import { sectionKind } from './stack.js';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});

/**
 * The document of an account that has no site yet: a site record with atmo.page's default theme
 * and one home page with the profile at the side. `startSite` then picks what the first page is.
 * `rkey`: a fresh TID for the home page.
 *
 * Decision (E4d): the home page has no `preset` until `startSite` runs, so "not chosen yet" is
 * readable from the records (`isBlank`).
 */
export function blankDocument(did: string, rkey: string): PageDocument {
	return {
		did,
		origin: 'blank',
		site: {
			cid: null,
			value: {
				$type: 'page.atmo.site',
				home: `at://${did}/page.atmo.page/${rkey}`,
				theme: {
					preset: 'classic-1',
					scheme: 'auto',
					accent: toColor('pink')!,
					base: toColor('stone')!,
					bodyFont: { generic: 'sans' },
					headingFont: { generic: 'sans' },
					cardRadius: 'xl',
					buttonRadius: 'xl',
					surface: 'flat',
					density: 'normal'
				}
			} as PageDocument['site']['value']
		},
		pages: [
			{
				rkey,
				cid: null,
				value: {
					$type: 'page.atmo.page',
					site: `at://${did}/page.atmo.site/self`,
					path: '/',
					sections: [profileNode('side') as unknown as PageNode]
				}
			}
		],
		tasks: [],
		deleted: []
	};
}

export { isBlank };

/**
 * What a site uses, for progressive disclosure (spec §5.1): controls for these are shown; others
 * are one step away. Derived from the records only, so nothing can drift.
 */
export interface Capabilities {
	/** `startSite` has not run: the first page is still to be chosen. */
	blank: boolean;
	/** Any page has more than one section besides the profile. */
	sections: boolean;
	/** Section kinds in use on any page. */
	kinds: { grid: boolean; links: boolean; list: boolean; text: boolean; other: boolean };
	/** More than one page. */
	pages: boolean;
	/** `site.navigation` has entries. */
	navigation: boolean;
	/** Item pages (a list whose posts open on this site). */
	itemPages: boolean;
	/** A node with its own colour, or a text style other than the default. */
	cardStyles: boolean;
	/** A layout other than the editor's grid and flows (a custom grid, an unknown layout). */
	customLayouts: boolean;
	/** The site theme differs from the default, or a page has its own. */
	theme: boolean;
}

const DEFAULT_THEME = blankDocument('did:plc:x', 'x').site.value.theme;

function walk(nodes: readonly PageNode[], visit: (node: PageNode) => void) {
	for (const node of nodes) {
		visit(node);
		if (Array.isArray(node.children)) walk(node.children as PageNode[], visit);
	}
}

export function capabilities(doc: PageDocument): Capabilities {
	const kinds = { grid: false, links: false, list: false, text: false, other: false };
	let sections = false;
	let cardStyles = false;
	let customLayouts = false;
	let itemPages = false;
	const sectionsOf = (page: StoredPage) => (page.value.sections ?? []) as PageNode[];
	for (const page of doc.pages) {
		const top = sectionsOf(page);
		const content = top.filter((node) => sectionKind(node as never) !== 'profile');
		if (content.length > 1) sections = true;
		for (const node of content) {
			const kind = sectionKind(node as never);
			if (kind === 'profile') continue;
			kinds[kind] = true;
		}
		if (typeof page.value.path === 'string' && page.value.path.includes(':')) itemPages = true;
		walk(top, (node) => {
			const style = obj(node.style);
			if (style.color || (style.surface && style.surface !== 'default')) cardStyles = true;
			if (style.textSize || style.align || style.verticalAlign) cardStyles = true;
			const layout = obj(node.layout);
			if (layout.$type === 'page.atmo.layout#grid' && !isBentoGrid(node as never)) {
				customLayouts = true;
			} else if (
				layout.$type &&
				layout.$type !== 'page.atmo.layout#grid' &&
				layout.$type !== 'page.atmo.layout#flow'
			) {
				customLayouts = true;
			}
		});
	}
	const theme =
		JSON.stringify(doc.site.value.theme ?? null) !== JSON.stringify(DEFAULT_THEME) ||
		doc.pages.some((page) => page.value.theme !== undefined);
	return {
		blank: isBlank(doc),
		sections,
		kinds,
		pages: doc.pages.length > 1,
		navigation: (doc.site.value.navigation ?? []).length > 0,
		itemPages,
		cardStyles,
		customLayouts,
		theme
	};
}
