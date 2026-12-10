import { defineLexiconConfig } from '@atcute/lex-cli';

/** `pnpm page:lexicons`: TypeScript types and validators for the page.atmo lexicons. */
export default defineLexiconConfig({
	generate: {
		files: ['src/lib/lexicons/page.atmo.*.json'],
		outdir: 'src/lib/page/generated/',
		clean: true
	}
});
