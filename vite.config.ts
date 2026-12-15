import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import adapter from '@sveltejs/adapter-auto';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// adapter-auto only supports some environments, see https://svelte.dev/docs/kit/adapter-auto for a list.
			// If your environment is not supported, or you settled on a specific environment, switch out the adapter.
			// See https://svelte.dev/docs/kit/adapters for more information about adapters.
			adapter: adapter()
		})
	],
	resolve: { dedupe: ['svelte', 'bits-ui', '@internationalized/date'] },
	ssr: { noExternal: ['i18n-iso-countries'] },
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				// These are plain ESM path arrays. Late prebundling reloads the logo audit mid-test.
				optimizeDeps: {
					exclude: [
						'book-open',
						'calendar-days',
						'camera',
						'cloud',
						'gamepad-2',
						'globe',
						'grid-2x2-plus',
						'notebook-pen',
						'radio',
						'sprout',
						'sticker',
						'toolbox',
						'video'
					].map((name) => `@sketchyicons/svelte/icons/${name}`)
				},
				test: {
					name: 'client',
					browser: {
						enabled: true,
						provider: playwright(),
						instances: [{ browser: 'chromium', headless: true }]
					},
					include: ['src/**/*.svelte.{test,spec}.{js,ts}'],
					exclude: ['src/lib/server/**', 'src/tests/events/**']
				}
			},

			{
				extends: './vite.config.ts',
				test: {
					name: 'events',
					include: ['src/tests/events/**/*.svelte.spec.ts'],
					browser: {
						enabled: true,
						provider: playwright(),
						instances: [{ browser: 'chromium', headless: true }],
						viewport: { width: 1280, height: 1000 }
					}
				}
			},
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
