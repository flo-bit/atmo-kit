import prettier from 'eslint-config-prettier';
import path from 'node:path';
import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import { defineConfig, globalIgnores, includeIgnoreFile } from 'eslint/config';
import globals from 'globals';
import ts from 'typescript-eslint';

const gitignorePath = path.resolve(import.meta.dirname, '.gitignore');

export default defineConfig(
	includeIgnoreFile(gitignorePath),
	// HLS .ts fixtures are binary MPEG transport streams, not TypeScript.
	// `page/generated` and `page/sources/generated` are lex-cli output (`pnpm page:lexicons`,
	// `pnpm page:sources-lexicons`).
	globalIgnores([
		'static/playground/video/*.ts',
		'src/lib/richtext/vendor/markdown-tree.js',
		'src/lib/page/editor/core/vendor/grid-layout.js',
		'src/lib/page/generated/**',
		'src/lib/page/sources/generated/**'
	]),
	js.configs.recommended,
	ts.configs.recommended,
	svelte.configs.recommended,
	prettier,
	svelte.configs.prettier,
	{
		languageOptions: { globals: { ...globals.browser, ...globals.node } },
		rules: {
			// typescript-eslint strongly recommend that you do not use the no-undef lint rule on TypeScript projects.
			// see: https://typescript-eslint.io/troubleshooting/faqs/eslint/#i-get-errors-from-the-no-undef-rule-about-global-variables-not-being-defined-even-though-there-are-no-typescript-errors
			'no-undef': 'off'
		}
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
		languageOptions: {
			parserOptions: {
				// No type-aware lint rules are enabled; svelte-check handles types.
				extraFileExtensions: ['.svelte'],
				parser: ts.parser
			}
		}
	},
	{
		files: ['src/lib/**/*.svelte'],
		rules: {
			// Library links are supplied by consumers or point to external sites.
			// Importing SvelteKit's resolve() would couple the kit to an app router.
			'svelte/no-navigation-without-resolve': 'off'
		}
	},
	{
		files: ['src/lib/events/**/*.svelte'],
		rules: {
			// Assignments to $bindable props notify the host even when not read locally.
			'no-useless-assignment': 'off'
		}
	},
	{
		// Override or add rule settings here, such as:
		// 'svelte/button-has-type': 'error'
		rules: {}
	}
);
