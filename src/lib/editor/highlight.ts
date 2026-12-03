// lowlight (highlight.js) for code blocks being written, loaded when the first one is shown.
// Its output is a tree, which becomes decorations: the text is never parsed as markup.
import { createLowlight } from 'lowlight';
import type { CodeLanguage } from '../richtext/code-languages.js';

export type HighlightSpan = { from: number; to: number; class: string };

type Tree = {
	type: string;
	value?: string;
	properties?: { className?: unknown };
	children?: Tree[];
};

const lowlight = createLowlight();
const loading = new Map<string, Promise<void>>();

/** Loads and registers a language's grammar once; resolves when it can be used. */
export function loadLanguage(language: CodeLanguage): Promise<void> {
	if (lowlight.registered(language.name)) return Promise.resolve();
	let pending = loading.get(language.name);
	if (!pending) {
		pending = language
			.load()
			.then((module) => {
				lowlight.register(language.name, module.default);
				if (language.aliases?.length) lowlight.registerAlias(language.name, [...language.aliases]);
			})
			.catch((error) => {
				loading.delete(language.name);
				throw error;
			});
		loading.set(language.name, pending);
	}
	return pending;
}

export function isLoaded(language: CodeLanguage): boolean {
	return lowlight.registered(language.name);
}

// The scopes `ArticleCodeBlock`'s theme colours. Nested scopes become one span per piece of
// text, with the classes of the innermost of these around it: the colour it has when reading,
// where the inner element overrides the outer one.
const STYLED = new Set(
	'keyword doctag template-tag template-variable type variable title attr attribute literal meta number operator selector-attr selector-class selector-id regexp string built_in symbol comment code formula name quote selector-tag selector-pseudo section bullet emphasis strong addition deletion'
		.split(' ')
		.map((name) => `hljs-${name}`)
);

/** Flat, non-overlapping spans with the classes of the innermost styled scope around them. */
function spans(tree: Tree, offset: number, classes: string, result: HighlightSpan[]): number {
	if (tree.type === 'text') {
		const length = tree.value?.length ?? 0;
		if (classes && length) {
			const last = result.at(-1);
			if (last && last.to === offset && last.class === classes) last.to += length;
			else result.push({ from: offset, to: offset + length, class: classes });
		}
		return offset + length;
	}
	const names = tree.properties?.className;
	const inner =
		tree.type === 'element' &&
		Array.isArray(names) &&
		names.some((name) => STYLED.has(String(name)))
			? names.join(' ')
			: classes;
	for (const child of tree.children ?? []) offset = spans(child, offset, inner, result);
	return offset;
}

/** Highlights `code` as `language` (registered), as class names over character ranges. */
export function highlight(code: string, language: string): HighlightSpan[] {
	const result: HighlightSpan[] = [];
	spans(lowlight.highlight(language, code) as Tree, 0, '', result);
	return result;
}

// Detecting reads only the start of a block, and its result is kept while that does not change.
const DETECT_LENGTH = 2000;
const detected = new Map<string, string | undefined>();

/** The registered language among `subset` that `code` most likely is, if any. */
export function detect(code: string, subset: readonly string[]): string | undefined {
	const sample = code.slice(0, DETECT_LENGTH);
	const key = `${subset.join(',')}\n${sample}`;
	if (detected.has(key)) return detected.get(key);
	const names = subset.filter((name) => lowlight.registered(name));
	const found = names.length
		? (lowlight.highlightAuto(sample, { subset: names }).data?.language ?? undefined)
		: undefined;
	if (detected.size > 64) detected.delete(detected.keys().next().value!);
	detected.set(key, found);
	return found;
}
