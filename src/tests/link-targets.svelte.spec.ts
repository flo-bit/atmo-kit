import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import RichTextEditor from '../lib/components/RichTextEditor.svelte';
import type { LinkTargets } from '../lib/richtext/link-targets.js';

const did = 'did:plc:izttpdp3l6vss5crelt5kcux';
const target = `at:space/${did}/works.atmo.notes.page/abc/${did}/works.atmo.notes.document/self`;
const linkTargets: LinkTargets = { match: ['at'], href: (url) => `/note/${url.split('/')[3]}` };

function paste(element: Element, text: string) {
	const data = new DataTransfer();
	data.setData('text/plain', text);
	element.dispatchEvent(
		new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
	);
}

async function setup(value: string, targets: LinkTargets | null = linkTargets) {
	const onupdate = vi.fn();
	render(RichTextEditor, {
		label: 'Article',
		markdown: 'article',
		menus: true,
		value,
		linkTargets: targets ?? undefined,
		onupdate
	});
	const editor = page.getByRole('textbox', { name: 'Article' });
	await expect.element(editor).toBeVisible();
	return { editor, text: () => onupdate.mock.calls.at(-1)?.[0].text };
}

describe('link targets in the editor', () => {
	it('loads such a link with the app href and saves it unchanged', async () => {
		const { editor, text } = await setup(`See [the plan](${target}).`);
		const link = page.getByRole('link', { name: 'the plan' });
		await expect.element(link).toHaveAttribute('href', '/note/abc');
		await expect.element(link).toHaveAttribute('data-link-target', target);
		await editor.click();
		await userEvent.keyboard('{Control>}{End}{/Control} Done');
		await expect.poll(text).toBe(`See [the plan](${target}). Done`);
	});

	it('leaves them text without the opt-in', async () => {
		const { editor, text } = await setup(`See [the plan](${target}).`, null);
		await expect.element(editor).toHaveTextContent('See the plan.');
		expect(editor.element().querySelector('a')).toBeNull();
		await editor.click();
		await userEvent.keyboard('{Control>}{End}{/Control}!');
		await expect.poll(text).toBe('See the plan.!');
	});

	it('makes a link of a pasted target, and of one typed as Markdown', async () => {
		const { editor, text } = await setup('');
		await editor.click();
		await userEvent.keyboard('A ');
		paste(editor.element(), target);
		await expect.poll(text).toBe(`A [${target}](${target})`);
		await userEvent.keyboard(' and [[b](at://did:plc:abc/x.y.z/k)');
		await expect.poll(text).toBe(`A [${target}](${target}) and [b](at://did:plc:abc/x.y.z/k)`);
		// Never a dangerous one.
		await userEvent.keyboard(' [[c](javascript:alert(1))');
		await expect.poll(text).toContain('\\[c](javascript:alert(1))');
		paste(editor.element(), ' data:text/html,x');
		await expect.poll(text).toContain('data:text/html,x');
		expect(editor.element().querySelectorAll('a')).toHaveLength(2);
	});

	it('takes a target in the link dialog, and refuses scripts', async () => {
		const { editor, text } = await setup('Some plain words');
		await editor.click();
		await new Promise((resolve) => setTimeout(resolve, 50));
		const node = editor.element().querySelector('p')!.firstChild!;
		const range = document.createRange();
		range.setStart(node, 5);
		range.setEnd(node, 10);
		window.getSelection()!.removeAllRanges();
		window.getSelection()!.addRange(range);
		await expect.element(page.getByRole('toolbar', { name: 'Formatting' })).toBeVisible();
		await userEvent.keyboard('{Control>}k{/Control}');
		const address = page.getByRole('textbox', { name: 'Link address' });
		await address.fill('javascript:alert(1)');
		await userEvent.keyboard('{Enter}');
		await expect.element(address).toHaveAttribute('aria-invalid', 'true');
		await address.fill(target);
		await userEvent.keyboard('{Enter}');
		await expect.poll(text).toBe(`Some [plain](${target}) words`);
		await userEvent.keyboard('{ArrowLeft}');
		await expect
			.element(page.getByRole('group', { name: 'Link' }).getByRole('link'))
			.toHaveAttribute('href', '/note/abc');
	});
});
