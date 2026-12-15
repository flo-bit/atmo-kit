import { afterEach, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import EventLocationMap from '../../lib/events/event-view/EventLocationMap.svelte';
import './theme.css';

afterEach(() => vi.restoreAllMocks());

it('keeps the address and map links when the browser has no WebGL2', async () => {
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

	const { container } = await render(EventLocationMap, {
		geoLocation: {
			lat: 52.49833,
			lng: 13.38107,
			label: 'Oranienstraße 1, Berlin',
			googleMapsUrl: 'https://maps.example/google',
			osmUrl: 'https://maps.example/osm'
		}
	});

	await expect.element(page.getByText('Oranienstraße 1, Berlin')).toBeVisible();
	await expect.element(page.getByRole('link', { name: 'OpenStreetMap' })).toBeVisible();
	await expect.poll(() => container.querySelector('.maplibregl-map, .h-64')).toBeNull();
});
