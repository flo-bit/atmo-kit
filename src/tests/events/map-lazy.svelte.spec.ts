import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import EventLocationMap from '../../lib/events/event-view/EventLocationMap.svelte';
import { loadMap } from '../../lib/events/event-view/load-map.js';
import LocationMapFixture from './LocationMapFixture.svelte';
import './theme.css';

// Stands for fetching MapLibre: these tests count the fetches and decide how each one ends.
vi.mock('../../lib/events/event-view/load-map.js', () => ({ loadMap: vi.fn() }));

type MapModule = Awaited<ReturnType<typeof loadMap>>;
const fixtureModule = { default: LocationMapFixture } as unknown as MapModule;

beforeEach(() => {
	vi.mocked(loadMap).mockReset();
});
afterEach(() => vi.restoreAllMocks());

const geoLocation = {
	lat: 52.49833,
	lng: 13.38107,
	label: 'Oranienstraße 1, Berlin',
	googleMapsUrl: 'https://maps.example/google',
	osmUrl: 'https://maps.example/osm'
};

async function expectAddress() {
	await expect.element(page.getByText('Oranienstraße 1, Berlin')).toBeVisible();
	await expect.element(page.getByRole('link', { name: 'Google Maps' })).toBeVisible();
	await expect.element(page.getByRole('link', { name: 'OpenStreetMap' })).toBeVisible();
	await expect.element(page.getByRole('button', { name: 'Copy coordinates' })).toBeVisible();
}

/** Long enough for a mounted component to have asked for its map. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 100));

it('does not fetch the map for an event without coordinates', async () => {
	const { container } = await render(EventLocationMap, { geoLocation: null });

	await settled();
	expect(container.querySelector('*')).toBeNull();
	expect(loadMap).not.toHaveBeenCalled();
});

it('does not fetch the map when the browser has no WebGL2', async () => {
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

	const { container } = await render(EventLocationMap, { geoLocation });

	await expectAddress();
	await settled();
	expect(container.querySelector('.h-64')).toBeNull();
	expect(loadMap).not.toHaveBeenCalled();
});

it('fetches the map once, holding its place until it arrives', async () => {
	let arrive: (module: MapModule) => void = () => {};
	vi.mocked(loadMap).mockReturnValue(new Promise((resolve) => (arrive = resolve)));

	const { container, rerender } = await render(EventLocationMap, { geoLocation });

	// The address, the links and the copy button do not wait for the map.
	await expectAddress();
	await expect.poll(() => vi.mocked(loadMap).mock.calls.length).toBe(1);
	const place = container.querySelector<HTMLElement>('.h-64')!;
	expect(place.childElementCount).toBe(0);
	expect(place.getBoundingClientRect().height).toBe(256);

	arrive(fixtureModule);

	await expect
		.element(page.getByRole('img', { name: 'Map at 52.49833, 13.38107' }))
		.toBeInTheDocument();
	expect(container.querySelector('.h-64')).toBe(place);
	expect(place.getBoundingClientRect().height).toBe(256);

	// Another place is shown on the map already fetched.
	await rerender({ geoLocation: { ...geoLocation, lat: 42, lng: 13 } });
	await expect.element(page.getByRole('img', { name: 'Map at 42, 13' })).toBeInTheDocument();
	expect(loadMap).toHaveBeenCalledTimes(1);
});

it('keeps the address and map links when the map cannot be fetched', async () => {
	// As after a deploy that removed the file, or on a dropped connection.
	vi.mocked(loadMap).mockRejectedValue(
		new TypeError('Failed to fetch dynamically imported module')
	);

	const { container } = await render(EventLocationMap, { geoLocation });

	await expect.poll(() => vi.mocked(loadMap).mock.calls.length).toBe(1);
	await expect.poll(() => container.querySelector('.h-64')).toBeNull();
	await expectAddress();
	await settled();
	expect(loadMap).toHaveBeenCalledTimes(1);
});
