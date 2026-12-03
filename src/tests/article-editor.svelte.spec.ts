import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import RichTextEditor from '../lib/components/RichTextEditor.svelte';

const article = [
	'# A pasted article',
	'Hard-wrapped text that continues\non the next line with **bold**.',
	'![A cat](https://example.com/cat.png)',
	'| a | b |\n| --- | --- |\n| 1 | 2 |',
	'- one\n- two',
	'```js\nlet a = 1;\n```'
].join('\n\n');

function paste(element: Element, fill: (data: DataTransfer) => void) {
	const data = new DataTransfer();
	fill(data);
	element.dispatchEvent(
		new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
	);
}

describe('article editor', () => {
	it('takes a whole pasted Markdown article', async () => {
		const onupdate = vi.fn();
		render(RichTextEditor, { label: 'Article', markdown: 'article', onupdate });
		const editor = page.getByRole('textbox', { name: 'Article' });
		await expect.element(editor).toBeVisible();
		paste(editor.element(), (data) => data.setData('text/plain', article));
		await expect.element(page.getByRole('heading', { name: 'A pasted article' })).toBeVisible();
		await expect.element(page.getByRole('img', { name: 'A cat' })).toBeInTheDocument();
		await expect.element(page.getByRole('table')).toBeVisible();
		await expect
			.element(editor)
			.toHaveTextContent('Hard-wrapped text that continues on the next line with bold.');
		expect(onupdate.mock.calls.at(-1)?.[0].text).toBe(
			article.replace('continues\non', 'continues on')
		);
	});

	it('moves between table cells with Tab', async () => {
		const onupdate = vi.fn();
		render(RichTextEditor, {
			label: 'Article',
			markdown: 'article',
			value: '| a | b |\n| --- | --- |\n| 1 | 2 |',
			onupdate
		});
		await expect.element(page.getByRole('table')).toBeVisible();
		await page.getByRole('cell', { name: '1' }).click();
		await userEvent.keyboard('{Tab}x');
		await expect
			.poll(() => onupdate.mock.calls.at(-1)?.[0].text)
			.toBe('| a | b |\n| --- | --- |\n| 1 | x |');
		// Tab in the last cell adds a row.
		await userEvent.keyboard('{Tab}y');
		await expect
			.poll(() => onupdate.mock.calls.at(-1)?.[0].text)
			.toBe('| a | b |\n| --- | --- |\n| 1 | x |\n| y |  |');
	});

	it('stores pasted image files through the app', async () => {
		const onupdate = vi.fn();
		const upload = vi.fn(async () => 'local:1');
		render(RichTextEditor, {
			label: 'Article',
			markdown: 'article',
			images: { upload, src: (url) => (url === 'local:1' ? '/favicon.png' : undefined) },
			onupdate
		});
		const editor = page.getByRole('textbox', { name: 'Article', exact: true });
		await expect.element(editor).toBeVisible();
		const file = new File([new Uint8Array([1])], 'cat.png', { type: 'image/png' });
		paste(editor.element(), (data) => data.items.add(file));
		await expect.poll(() => onupdate.mock.calls.at(-1)?.[0].text).toBe('![](local:1)');
		expect(upload).toHaveBeenCalledWith(file);
	});

	it('edits the description and caption of a clicked image, and removes it', async () => {
		const onupdate = vi.fn();
		const { container } = render(RichTextEditor, {
			label: 'Article',
			markdown: 'article',
			value: '![](local:1)',
			images: { src: (url) => (url === 'local:1' ? '/favicon.png' : undefined) },
			onupdate
		});
		const editor = page.getByRole('textbox', { name: 'Article', exact: true });
		await expect.element(editor).toBeVisible();
		const image = () => container.querySelector<HTMLElement>('figure[data-image]')!;
		// Nothing to type under the image itself.
		expect(image().querySelector('input')).toBeNull();
		expect(image().querySelector('img')?.referrerPolicy).toBe('no-referrer');
		image().click();
		await page.getByRole('textbox', { name: 'Alt text' }).fill('A cat\non a rug');
		await page.getByRole('textbox', { name: 'Caption' }).fill('Tom, asleep');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect
			.poll(() => onupdate.mock.calls.at(-1)?.[0].text)
			.toBe('![A cat on a rug](local:1 "Tom, asleep")');
		expect(image().querySelector('img')?.alt).toBe('A cat on a rug');
		expect(image().querySelector('figcaption')?.textContent).toBe('Tom, asleep');
		expect(image().querySelector('figcaption')?.hidden).toBe(false);
		await expect.element(editor).toHaveFocus();

		// Enter while the image is selected opens the dialog too; clearing the caption hides it.
		await userEvent.keyboard('{Enter}');
		await expect
			.element(page.getByRole('textbox', { name: 'Alt text' }))
			.toHaveValue('A cat on a rug');
		await expect.element(page.getByRole('textbox', { name: 'Caption' })).toHaveValue('Tom, asleep');
		await page.getByRole('textbox', { name: 'Caption' }).fill('');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect
			.poll(() => onupdate.mock.calls.at(-1)?.[0].text)
			.toBe('![A cat on a rug](local:1)');
		expect(image().querySelector('figcaption')?.hidden).toBe(true);

		image().click();
		await expect.element(page.getByRole('button', { name: 'Remove' })).toBeVisible();
		await page.getByRole('button', { name: 'Remove' }).click();
		await expect.poll(() => onupdate.mock.calls.at(-1)?.[0].text).toBe('');
		await expect.element(editor).toHaveFocus();
	});

	it('does not edit images when disabled or after an outside update replaces the document', async () => {
		const onupdate = vi.fn();
		const { container, rerender } = render(RichTextEditor, {
			label: 'Article',
			markdown: 'article',
			value: 'Intro\n\n![](local:1)',
			images: { src: (url) => (url === 'local:1' ? '/favicon.png' : undefined) },
			disabled: true,
			onupdate
		});
		await expect.element(page.getByRole('textbox', { name: 'Article', exact: true })).toBeVisible();
		container.querySelector<HTMLElement>('figure[data-image]')!.click();
		await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();

		await rerender({ disabled: false });
		container.querySelector<HTMLElement>('figure[data-image]')!.click();
		await expect.element(page.getByRole('dialog')).toBeVisible();

		// Disabling while open closes the dialog.
		await rerender({ disabled: true });
		await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();

		// Reopen, then replace the document with shorter text from outside: dialog closes cleanly.
		await rerender({ disabled: false });
		container.querySelector<HTMLElement>('figure[data-image]')!.click();
		await expect.element(page.getByRole('dialog')).toBeVisible();
		await rerender({ value: 'Short' });
		await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
		expect(onupdate).not.toHaveBeenCalled();
	});
});

describe('article extras in the editor', () => {
	async function typed(keys: string) {
		const onupdate = vi.fn();
		render(RichTextEditor, { label: 'Article', markdown: 'article', onupdate });
		const editor = page.getByRole('textbox', { name: 'Article' });
		await expect.element(editor).toBeVisible();
		await editor.click();
		await userEvent.keyboard(keys);
		return () => onupdate.mock.calls.at(-1)?.[0].text;
	}

	it('makes math from typed dollars, but not from prices', async () => {
		const text = await typed('Area $a^2$ costs $5 and $10');
		await expect.poll(text).toBe('Area $a^2$ costs $5 and $10');
		await expect.element(page.getByText('a^2', { exact: true })).toHaveAttribute('data-math');
	});

	it('makes a task list from a typed box and toggles it', async () => {
		const text = await typed('[[ ] buy milk');
		await expect.poll(text).toBe('- [ ] buy milk');
		await page.getByRole('checkbox').click();
		await expect.poll(text).toBe('- [x] buy milk');
	});

	it('makes footnotes from typed references', async () => {
		const text = await typed('A claim[[^1]{Enter}[[^1]: The source');
		await expect.poll(text).toBe('A claim[^1]\n\n[^1]: The source');
	});
});

describe('article menus', () => {
	async function setup(value = '') {
		const onupdate = vi.fn();
		render(RichTextEditor, { label: 'Article', markdown: 'article', menus: true, value, onupdate });
		const editor = page.getByRole('textbox', { name: 'Article' });
		await expect.element(editor).toBeVisible();
		await editor.click();
		return { editor, text: () => onupdate.mock.calls.at(-1)?.[0].text };
	}
	/** Select the first occurrence of `word`, as dragging over it would. */
	async function select(editor: { element(): Element }, word: string) {
		// Shortly after gaining focus the editor writes its own selection to the page, which
		// would replace one set here in the meantime. A person's selection goes through it.
		await new Promise((resolve) => setTimeout(resolve, 50));
		const walker = document.createTreeWalker(editor.element(), NodeFilter.SHOW_TEXT);
		for (let node; (node = walker.nextNode() as Text | null);) {
			const index = node.data.indexOf(word);
			if (index < 0) continue;
			const range = document.createRange();
			range.setStart(node, index);
			range.setEnd(node, index + word.length);
			window.getSelection()!.removeAllRanges();
			window.getSelection()!.addRange(range);
			break;
		}
		await expect.element(page.getByRole('toolbar', { name: 'Formatting' })).toBeVisible();
	}

	it('lists blocks on a typed slash and filters them', async () => {
		const { text } = await setup();
		await userEvent.keyboard('/');
		const menu = page.getByRole('listbox', { name: 'Commands' });
		await expect.element(menu).toBeVisible();
		await expect.element(menu.getByRole('option', { name: 'Heading 1' })).toBeVisible();
		await userEvent.keyboard('head');
		await expect
			.element(menu.getByRole('option', { name: 'Bulleted list' }))
			.not.toBeInTheDocument();
		await userEvent.keyboard('{ArrowDown}{Enter}Title');
		await expect.poll(text).toBe('## Title');
		await expect.element(menu).not.toBeInTheDocument();
	});

	it('leaves a slash in a sentence and in code alone', async () => {
		const { text } = await setup();
		await userEvent.keyboard('and/or / else');
		await expect.element(page.getByRole('listbox', { name: 'Commands' })).not.toBeInTheDocument();
		await expect.poll(text).toBe('and/or / else');
	});

	it('makes a callout from the menu and changes its kind', async () => {
		const { text } = await setup();
		await userEvent.keyboard('/callout{Enter}Mind the gap');
		await expect.poll(text).toBe('> [!NOTE]\n> Mind the gap');
		await page.getByRole('combobox', { name: 'Callout type' }).selectOptions('warning');
		await expect.poll(text).toBe('> [!WARNING]\n> Mind the gap');
		await page.getByRole('combobox', { name: 'Callout type' }).selectOptions('');
		await expect.poll(text).toBe('> Mind the gap');
	});

	it('makes a callout and a highlight from what is typed', async () => {
		const { text } = await setup();
		await userEvent.keyboard('> [[!tip] Use ==this== often');
		await expect.poll(text).toBe('> [!TIP]\n> Use ==this== often');
	});

	it('names the language of a code block', async () => {
		const { text } = await setup();
		await userEvent.keyboard('/code{Enter}let a = 1;');
		await expect.poll(text).toBe('```\nlet a = 1;\n```');
		await page.getByRole('combobox', { name: 'Language' }).selectOptions('javascript');
		await expect.poll(text).toBe('```javascript\nlet a = 1;\n```');
		await page.getByRole('combobox', { name: 'Language' }).selectOptions('text');
		await expect.poll(text).toBe('```text\nlet a = 1;\n```');
		await page.getByRole('combobox', { name: 'Language' }).selectOptions('');
		await expect.poll(text).toBe('```\nlet a = 1;\n```');
	});

	it('adds a numbered footnote with its note', async () => {
		const { text } = await setup('A claim[^1]\n\n[^1]: The source');
		await select(page.getByRole('textbox', { name: 'Article' }), 'claim');
		await userEvent.keyboard('{ArrowRight} /footnote{Enter}Another');
		await expect.poll(text).toBe('A claim [^2][^1]\n\n[^1]: The source\n\n[^2]: Another');
	});

	it('offers table changes inside a table', async () => {
		const { text } = await setup('| a | b |\n| --- | --- |\n| 1 | 2 |');
		await page.getByRole('cell', { name: '2' }).click();
		await userEvent.keyboard(' /');
		const menu = page.getByRole('listbox', { name: 'Commands' });
		await expect.element(menu.getByRole('option', { name: 'Add row' })).toBeVisible();
		await expect.element(menu.getByRole('option', { name: 'Heading 1' })).not.toBeInTheDocument();
		await userEvent.keyboard('add col{Enter}');
		await expect.poll(text).toBe('| a | b |  |\n| --- | --- | --- |\n| 1 | 2 |  |');
	});

	it('formats a selection and turns its block into another', async () => {
		const { editor, text } = await setup('Some plain words');
		await select(editor, 'plain');
		await page.getByRole('button', { name: /^Highlight/ }).click();
		await page.getByRole('button', { name: /^Bold/ }).click();
		await expect.poll(text).toBe('Some **==plain==** words');
		await expect
			.element(page.getByRole('button', { name: /^Bold/ }))
			.toHaveAttribute('aria-pressed', 'true');
		await page.getByRole('button', { name: 'Turn into' }).click();
		await page.getByRole('option', { name: 'Heading 2' }).click();
		await expect.poll(text).toBe('## Some **==plain==** words');
	});

	it('adds, shows and removes a link', async () => {
		const { editor, text } = await setup('Some plain words');
		await select(editor, 'plain');
		await userEvent.keyboard('{Control>}k{/Control}');
		const address = page.getByRole('textbox', { name: 'Link address' });
		await expect.element(address).toHaveFocus();
		await userEvent.keyboard('javascript:alert(1){Enter}');
		await expect.element(address).toHaveAttribute('aria-invalid', 'true');
		await address.fill('example.com/page');
		await userEvent.keyboard('{Enter}');
		await expect.poll(text).toBe('Some [plain](https://example.com/page) words');
		await expect.element(editor).toHaveFocus();
		// With the cursor in the link, its address is shown.
		await userEvent.keyboard('{ArrowLeft}');
		const link = page.getByRole('group', { name: 'Link' });
		await expect
			.element(link.getByRole('link'))
			.toHaveAttribute('href', 'https://example.com/page');
		await link.getByRole('button', { name: 'Remove link' }).click();
		await expect.poll(text).toBe('Some plain words');
	});

	it('has no menus unless asked', async () => {
		render(RichTextEditor, { label: 'Article', markdown: 'article' });
		const editor = page.getByRole('textbox', { name: 'Article' });
		await expect.element(editor).toBeVisible();
		await editor.click();
		await userEvent.keyboard('/');
		await expect.element(editor).toHaveTextContent('/');
		expect(document.querySelector('[role="listbox"]')).toBeNull();
	});
});

describe('deferred updates', () => {
	const para = 'Some **bold** text with a [link](https://example.com) and `code` in it.';
	const long = Array.from({ length: 900 }, () => para).join('\n\n');

	async function setup(props: Record<string, unknown>) {
		const onupdate = vi.fn();
		let instance: import('@tiptap/core').Editor | null = null;
		const rendered = render(RichTextEditor, {
			label: 'Article',
			markdown: 'article',
			onupdate,
			...props,
			get editor() {
				return instance;
			},
			set editor(next) {
				instance = next;
			}
		});
		await expect.element(page.getByRole('textbox', { name: 'Article' })).toBeVisible();
		await expect.poll(() => instance).toBeTruthy();
		instance!.commands.focus('start');
		await expect.element(page.getByRole('textbox', { name: 'Article' })).toHaveFocus();
		return { onupdate, rendered, editor: () => instance! };
	}
	const first = (onupdate: ReturnType<typeof vi.fn>, at = -1) =>
		String(onupdate.mock.calls.at(at)?.[0].text ?? '').slice(0, 8);

	it('are off by default: a long text is written on every keystroke', async () => {
		const { onupdate } = await setup({ value: long });
		await userEvent.keyboard('abc');
		expect(onupdate).toHaveBeenCalledTimes(3);
		expect(first(onupdate)).toBe('abcSome ');
	});

	it('with deferUpdates, wait for a pause, and are written at once on blur', async () => {
		const { onupdate, editor } = await setup({ value: long, deferUpdates: true });
		await userEvent.keyboard('abc');
		expect(onupdate).not.toHaveBeenCalled();
		await expect.poll(() => onupdate.mock.calls.length).toBe(1);
		expect(first(onupdate)).toBe('abcSome ');
		await userEvent.keyboard('d');
		(editor().view.dom as HTMLElement).blur();
		expect(onupdate).toHaveBeenCalledTimes(2);
		expect(first(onupdate)).toBe('abcdSome');
	});

	it('are written before the app sees unload, navigation and shortcuts', async () => {
		// The app's handlers come first, as a parent component's or a layout's do; the editor's
		// code is loaded already, as it is in an app that imports it.
		await import('../lib/editor/defer.js');
		const seen: string[] = [];
		let read = () => '';
		const app = (name: string) => () => seen.push(`${name}:${read()}`);
		const hidden = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState')!;
		const handlers: [EventTarget, string, (event: Event) => void][] = [
			[window, 'beforeunload', app('beforeunload')],
			[window, 'pagehide', app('pagehide')],
			[window, 'popstate', app('popstate')],
			[document, 'visibilitychange', app('visibilitychange')],
			[
				window,
				'keydown',
				(event: Event) => {
					if ((event as KeyboardEvent).ctrlKey) app('keydown')();
				}
			]
		];
		for (const [target, type, handler] of handlers) target.addEventListener(type, handler);
		try {
			const { onupdate } = await setup({ value: long, deferUpdates: true });
			read = () => first(onupdate);
			await userEvent.keyboard('a');
			window.dispatchEvent(new Event('beforeunload'));
			await userEvent.keyboard('b');
			window.dispatchEvent(new Event('pagehide'));
			await userEvent.keyboard('c');
			window.dispatchEvent(new PopStateEvent('popstate'));
			await userEvent.keyboard('d');
			Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
			document.dispatchEvent(new Event('visibilitychange'));
			delete (document as { visibilityState?: unknown }).visibilityState;
			await userEvent.keyboard('e');
			// Cmd/Ctrl+Enter submits a form or composer without blurring.
			window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true }));
		} finally {
			for (const [target, type, handler] of handlers) target.removeEventListener(type, handler);
			Object.defineProperty(Document.prototype, 'visibilityState', hidden);
		}
		expect(seen).toEqual([
			'beforeunload:aSome **',
			'pagehide:abSome *',
			'popstate:abcSome ',
			'visibilitychange:abcdSome',
			'keydown:abcdeSom'
		]);
	});

	it('flush() writes at once and returns the text', async () => {
		const { onupdate, rendered } = await setup({ value: long, deferUpdates: true });
		await userEvent.keyboard('fl');
		expect(onupdate).not.toHaveBeenCalled();
		const text = (rendered.component as unknown as { flush: () => string }).flush();
		expect(text.slice(0, 8)).toBe('flSome *');
		expect(first(onupdate)).toBe('flSome *');
	});

	it('are written on unmount, before the editor goes', async () => {
		const { onupdate, rendered } = await setup({ value: long, deferUpdates: true });
		await userEvent.keyboard('xy');
		expect(onupdate).not.toHaveBeenCalled();
		rendered.unmount();
		expect(first(onupdate)).toBe('xySome *');
	});

	it('start again from the new text when the app loads another one', async () => {
		const { onupdate, rendered, editor } = await setup({ value: 'short', deferUpdates: true });
		// A short text is written at once, then a long one loaded from outside counts as slow.
		await userEvent.keyboard('a');
		await expect.poll(() => onupdate.mock.calls.length).toBe(1);
		expect(onupdate.mock.calls[0][0].text).toBe('ashort');
		await rendered.rerender({ value: long });
		await expect.element(page.getByRole('textbox', { name: 'Article' })).toHaveTextContent(/^Some/);
		onupdate.mockClear();
		editor().commands.focus('start');
		await userEvent.keyboard('z');
		expect(onupdate).not.toHaveBeenCalled();
		// And back to a short one: written at once again.
		await rendered.rerender({ value: 'tiny' });
		await expect.element(page.getByRole('textbox', { name: 'Article' })).toHaveTextContent('tiny');
		onupdate.mockClear();
		editor().commands.focus('end');
		await userEvent.keyboard('!');
		expect(onupdate).toHaveBeenCalledTimes(1);
	});

	it('keep an edit not written yet when only the facets change', async () => {
		const { onupdate, rendered } = await setup({ value: long, deferUpdates: true });
		await userEvent.keyboard('q');
		await rendered.rerender({ value: long, facets: [] });
		expect(first(onupdate)).toBe('qSome **');
		await expect
			.element(page.getByRole('textbox', { name: 'Article' }))
			.toHaveTextContent(/^qSome/);
	});
});
