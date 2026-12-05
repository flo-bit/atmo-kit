import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Fixture from './PhotoLightboxSnippetsFixture.svelte';
import { photos } from './media-fixtures.js';
import './forms-fixture.css';

describe('lightbox snippets', () => {
	it('wraps each slide and marks the one on screen', async () => {
		render(Fixture, { photos, wrap: true });
		const dialog = page.getByRole('dialog');
		await expect.element(dialog).toBeVisible();
		await expect.element(page.getByTestId('slide-0').first()).toBeInTheDocument();
		const current = () =>
			[...document.querySelectorAll('[data-current="true"]')].map((node) =>
				node.getAttribute('data-testid')
			);
		await expect.poll(current).toEqual(['slide-0']);
		await page.getByRole('button', { name: 'Next photo' }).click();
		await expect.poll(current).toEqual(['slide-1']);
		await expect.element(dialog.getByRole('img', { name: 'Photo 2', exact: true })).toBeVisible();
	});
	it('puts actions for the photo on screen beside the position, without closing', async () => {
		render(Fixture, { photos });
		await page.getByRole('button', { name: 'Next photo' }).click();
		await page.getByRole('button', { name: 'Act' }).click();
		await expect.element(page.getByTestId('pressed')).toHaveTextContent('Photo 2');
		await expect.element(page.getByRole('dialog')).toBeVisible();
	});
});
