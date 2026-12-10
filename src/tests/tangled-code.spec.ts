import { describe, expect, it } from 'vitest';
import { codeLanguageOf, codeLines } from '../lib/tangled/code.js';

describe('codeLanguageOf', () => {
	it('picks the language by extension or file name', () => {
		expect(codeLanguageOf('src/lib/a.ts')).toMatchObject({ name: 'typescript' });
		expect(codeLanguageOf('scanner.go')).toMatchObject({ name: 'go' });
		expect(codeLanguageOf('App.svelte')).toMatchObject({ name: 'xml' });
		expect(codeLanguageOf('docker/Dockerfile')).toMatchObject({ name: 'dockerfile' });
		expect(codeLanguageOf('x', 'rust')).toMatchObject({ name: 'rust' });
	});

	it('guesses only for names without an extension, and leaves text and unknown files plain', () => {
		expect(codeLanguageOf('snippet')).toBe('auto');
		expect(codeLanguageOf('notes.txt')).toBeUndefined();
		expect(codeLanguageOf('build.log')).toBeUndefined();
		expect(codeLanguageOf('flake.nix')).toBeUndefined();
		expect(codeLanguageOf(undefined)).toBeUndefined();
	});
});

it('codeLines cuts highlighted spans at line ends', () => {
	const code = 'const a = "x\ny";\nb';
	const lines = codeLines(code, [
		{ from: 0, to: 5, class: 'hljs-keyword' },
		{ from: 10, to: 15, class: 'hljs-string' }
	]);
	expect(lines).toEqual([
		[
			{ text: 'const', class: 'hljs-keyword' },
			{ text: ' a = ' },
			{ text: '"x', class: 'hljs-string' }
		],
		[{ text: 'y"', class: 'hljs-string' }, { text: ';' }],
		[{ text: 'b' }]
	]);
	expect(codeLines('a\n\nb')).toEqual([[{ text: 'a' }], [], [{ text: 'b' }]]);
});
