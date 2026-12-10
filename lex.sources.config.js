import { defineLexiconConfig } from '@atcute/lex-cli';

/**
 * `pnpm page:sources-lexicons`: types and validators for the lexicons `page-sources` checks
 * answers against (calendar, location, atmo.rsvp, `tools.atmo.api.*`). The lexicon JSON lives in
 * `lexicons/page-sources/`, outside the package.
 */
export default defineLexiconConfig({
	generate: {
		files: ['lexicons/page-sources/**/*.json'],
		outdir: 'src/lib/page/sources/generated/',
		imports: ['@atcute/atproto', '@atcute/bluesky'],
		clean: true
	}
});
