import { accentColors, baseColors } from './palettes.js';

// Kit's inline scripts have the same body on every page, so a Content Security Policy can allow
// them by hash. Per-page values go in data attributes on the script element; the script reads
// them and uses only the names from its own lists.

const list = (names: readonly string[]) => JSON.stringify(names);
const eventBases = [...baseColors, 'sand', 'sage'];

/** Body of the head script `ThemeApply` (events) adds, to set an event's palette before paint. */
export const THEME_APPLY_SCRIPT =
	`(function(){var s=document.currentScript,e=document.documentElement,a=${list(accentColors)},b=${list(eventBases)},x=s&&s.getAttribute("data-accent"),y=s&&s.getAttribute("data-base");` +
	`b.concat(a).forEach(function(n){e.classList.remove(n)});e.classList.add(a.indexOf(x)<0?"pink":x,b.indexOf(y)<0?"zinc":y)})()`;

/** Body of the head script `PaletteApply` adds, to set a palette before paint. */
export const PALETTE_APPLY_SCRIPT =
	`(function(){var s=document.currentScript,e=document.documentElement,c=e.classList,o="data-atmo-own-palette",a=${list(accentColors)},b=${list(baseColors)},x=s&&s.getAttribute("data-accent"),y=s&&s.getAttribute("data-base");` +
	`if(!e.hasAttribute(o))e.setAttribute(o,a.concat(b).filter(function(n){return c.contains(n)}).join(" "));` +
	`if(a.indexOf(x)>=0){a.forEach(function(n){c.remove(n)});c.add(x)}if(b.indexOf(y)>=0){b.forEach(function(n){c.remove(n)});c.add(y)}})()`;

/** The bodies of every inline script Kit renders. */
export const kitInlineScripts: readonly string[] = [THEME_APPLY_SCRIPT, PALETTE_APPLY_SCRIPT];

/**
 * CSP hashes of `kitInlineScripts`, in the same order, for `script-src`, e.g. SvelteKit's
 * `csp.directives['script-src']`. Quote them in a raw header: `'sha256-…'`.
 */
export const kitInlineScriptHashes: readonly string[] = [
	'sha256-3SGiyynVFcfV7QUYdfMAMkKf7p9a3IFqojZKvLYJYDs=',
	'sha256-STrFzhqanKyZjPewoOxemzdpW3fhb1AVgaC0xU+c4vA='
];

const escapeAttribute = (value: string) =>
	value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A `<script>` element with a constant body and its values as escaped `data-*` attributes. */
export function inlineScript(body: string, data: Record<string, string>): string {
	const attributes = Object.entries(data)
		.filter(([name]) => /^[a-z][a-z0-9-]*$/.test(name))
		.map(([name, value]) => ` data-${name}="${escapeAttribute(value)}"`)
		.join('');
	return `<script${attributes}>${body}</` + 'script>';
}
