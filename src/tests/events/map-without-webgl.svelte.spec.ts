import { afterEach, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import EventLocationMap from '../../lib/events/event-view/EventLocationMap.svelte';
import './theme.css';

afterEach(() => vi.restoreAllMocks());

const geoLocation = {
	lat: 52.49833,
	lng: 13.38107,
	label: 'Oranienstraße 1, Berlin',
	googleMapsUrl: 'https://maps.example/google',
	osmUrl: 'https://maps.example/osm'
};

async function expectAddressWithoutMap(container: HTMLElement) {
	await expect.element(page.getByText('Oranienstraße 1, Berlin')).toBeVisible();
	await expect.element(page.getByRole('link', { name: 'Google Maps' })).toBeVisible();
	await expect.element(page.getByRole('link', { name: 'OpenStreetMap' })).toBeVisible();
	await expect.poll(() => container.querySelector('.maplibregl-map, .h-64')).toBeNull();
}

it('does not mount the map when the browser has no WebGL2', async () => {
	const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

	const { container } = await render(EventLocationMap, { geoLocation });

	await expectAddressWithoutMap(container);
	// Only the question was asked: a mounting map would ask again, and throw.
	expect(getContext).toHaveBeenCalledTimes(1);
});

it('keeps the address and map links when the map fails all the same', async () => {
	const getContext = HTMLCanvasElement.prototype.getContext;
	let asked = false;
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
		this: HTMLCanvasElement,
		...args: unknown[]
	) {
		if (asked) return null;
		asked = true;
		return (getContext as (...args: unknown[]) => RenderingContext | null).apply(this, args);
	});

	const { container } = await render(EventLocationMap, { geoLocation });

	await expectAddressWithoutMap(container);
	// The map did mount, and was refused its own context.
	expect(asked).toBe(true);
	expect(HTMLCanvasElement.prototype.getContext).toHaveBeenCalledTimes(2);
});
