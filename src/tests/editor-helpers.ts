import type { Editor } from '@tiptap/core';
import { expect } from 'vitest';
import type { Locator } from 'vitest/browser';

/**
 * Puts the caret at the end of an editor's text, or right after the first `after` in it, then
 * waits until the editor has settled, so that the next keys land there.
 *
 * Not with keys: Ctrl+End and End differ by platform (on macOS End scrolls and moves nothing),
 * and Ctrl+End can land in the empty line after a code block. Not with a click or a DOM
 * selection either: about 20 ms after the editor gains focus, ProseMirror writes its own
 * selection back to the page once, which on a slow CI runner undid a caret placed just before.
 */
export async function placeCaret(box: Locator, after?: string) {
	const editor = (box.element() as HTMLElement & { editor: Editor }).editor;
	let position: number | 'end' = 'end';
	if (after !== undefined) {
		editor.state.doc.descendants((node, pos) => {
			if (position !== 'end') return false;
			const at = node.isText ? node.text!.indexOf(after) : -1;
			if (at >= 0) position = pos + at + after.length;
		});
		if (position === 'end') throw new Error(`"${after}" is not in the editor`);
	}
	editor.commands.focus(position);
	await expect.element(box).toHaveFocus();
	await new Promise((resolve) => setTimeout(resolve, 50));
}
