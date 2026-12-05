import { describe, expect, it } from 'vitest';
import { parseMarkdown, richTextToMarkdown } from '../lib/richtext.js';
import written from './fixtures/richtext-029.json';

// What Kit 0.29 wrote for these texts, read and written without the keep options. Nothing may
// change for apps that do not opt in (compared over 4,800 Markdown files during review too),
// except a code fence's info string, now kept whole.
describe('without the keep options', () => {
	it.each(written)('writes as 0.29 did: %j', ({ text, article, plain }) => {
		expect(
			richTextToMarkdown(parseMarkdown(text, { article: true, detectLinks: true }), {
				article: true
			})
		).toBe(article);
		expect(richTextToMarkdown(parseMarkdown(text, { detectLinks: true }), {})).toBe(plain);
	});
});
