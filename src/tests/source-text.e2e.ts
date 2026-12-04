import { expect, test, type Page } from '@playwright/test';
import { openPage } from './e2e-helpers.js';

// HTML and front matter in ArticleEditor (the demo keeps both) are edited as their source text,
// with real keys.

const FRONT = '---\ntags: [walking, tools]\n---';

async function open(page: Page) {
	await openPage(page, '/components/ArticleEditor');
	const text = page.getByRole('textbox', { name: 'Text' });
	await expect(text.locator('[data-front-matter]')).toHaveText(FRONT);
	return text;
}

/** The editor's blocks, as `type: text` lines. */
function blocks(page: Page): Promise<string[]> {
	return page.evaluate(() => {
		type Json = { type: string; text?: string; content?: Json[] };
		const element = document.querySelector('[aria-label="Text"]') as unknown as {
			editor: { getJSON(): Json };
		};
		const text = (node: Json): string => node.text ?? (node.content ?? []).map(text).join('');
		return (element.editor.getJSON().content ?? []).map((node) => `${node.type}: ${text(node)}`);
	});
}

test('Enter from the title, then typing, writes after the front matter', async ({ page }) => {
	const text = await open(page);
	await page.getByRole('textbox', { name: 'Title' }).click();
	await page.keyboard.press('Enter');
	await page.keyboard.press('Enter');
	await expect(text).toBeFocused();
	// WebKit drops a key pressed in the same frame as the focus.
	await page.evaluate(() => new Promise(requestAnimationFrame));
	await page.keyboard.type('Hello ');
	const after = await blocks(page);
	expect(after[0]).toBe(`frontMatter: ${FRONT}`);
	expect(after[1]).toBe(
		'paragraph: Hello The week began with rain, so I stayed in and sorted notes.'
	);
});

/** Puts the cursor in the editor just after the first `after` in its text, then focuses it. */
async function cursorAfter(page: Page, after: string) {
	await page.evaluate((needle) => {
		const element = document.querySelector('[aria-label="Text"]') as unknown as {
			editor: {
				state: {
					doc: {
						descendants(
							visit: (node: { isText: boolean; text?: string }, pos: number) => boolean | void
						): void;
					};
				};
				commands: { focus(position: number): boolean };
			};
		};
		let found = -1;
		element.editor.state.doc.descendants((node, pos) => {
			if (found >= 0) return false;
			const at = node.isText ? (node.text ?? '').indexOf(needle) : -1;
			if (at >= 0) found = pos + at + needle.length;
		});
		element.editor.commands.focus(found);
	}, after);
	await expect(page.getByRole('textbox', { name: 'Text' })).toBeFocused();
	await page.evaluate(() => new Promise(requestAnimationFrame));
}

test('an HTML block is edited as text: typing, Enter and Backspace stay in it', async ({
	page
}) => {
	const text = await open(page);
	const block = text.locator('pre[data-html]').first();
	const before = (await block.textContent())!;
	await cursorAfter(page, '<details');
	await page.keyboard.type(' open');
	await expect(block).toHaveText(before.replace('<details>', '<details open>'));
	await cursorAfter(page, '<details open>');
	await page.keyboard.press('Enter');
	await page.keyboard.type('**x**');
	await expect(block).toHaveText(before.replace('<details>', '<details open>\n**x**'));
	await page.keyboard.press('Backspace');
	await expect(block).toHaveText(before.replace('<details>', '<details open>\n**x*'));
	// Nothing became HTML or Markdown formatting.
	await expect(block.locator('*')).toHaveCount(0);
});

test('a tag in a line is edited as text; beside it is plain text', async ({ page }) => {
	const text = await open(page);
	const line = async () => (await blocks(page)).find((entry) => entry.includes('Press'));
	await cursorAfter(page, '<kbd');
	await page.keyboard.type(' class="k"');
	await expect.poll(line).toBe('paragraph: Press <kbd class="k">Esc</kbd> to stop a walk early.');
	await expect(text.locator('code[data-html]', { hasText: '<kbd class="k">' })).toHaveCount(1);
	// After the tag: ordinary text, not part of it.
	await cursorAfter(page, '</kbd>');
	await page.keyboard.type('!');
	await expect.poll(line).toBe('paragraph: Press <kbd class="k">Esc</kbd>! to stop a walk early.');
	await expect(text.locator('code[data-html]', { hasText: '!' })).toHaveCount(0);
	// Backspace deletes the letter, then a character of the tag.
	await page.keyboard.press('Backspace');
	await page.keyboard.press('Backspace');
	await expect.poll(line).toBe('paragraph: Press <kbd class="k">Esc</kbd to stop a walk early.');
});
