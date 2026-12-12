import { afterEach, expect, it, vi } from 'vitest';
import { checkJpeg, fetchOgJpeg } from '../lib/og-render/images.js';

const origin = 'https://images.example.com';
const url = new URL('/card.jpg', origin);
afterEach(() => vi.unstubAllGlobals());

it('only reads the fixed HTTPS origin, without redirects or credentials', async () => {
	const fetch = vi.fn(
		async () => new Response(new Uint8Array([1, 2]), { headers: { 'Content-Type': 'image/jpeg' } })
	);
	vi.stubGlobal('fetch', fetch);
	for (const other of [
		'https://other.example.com',
		'http://images.example.com',
		'https://user@images.example.com'
	]) {
		await expect(fetchOgJpeg(new URL(other), origin)).rejects.toThrow('origin');
	}
	expect(fetch).not.toHaveBeenCalled();
	await expect(fetchOgJpeg(url, origin)).resolves.toEqual(new Uint8Array([1, 2]));
	expect(fetch).toHaveBeenCalledWith(url.href, {
		redirect: 'error',
		signal: expect.any(AbortSignal)
	});
});

it('cancels oversized streams even without an accurate content length', async () => {
	const cancel = vi.fn();
	const stream = new ReadableStream({
		start(controller) {
			controller.enqueue(new Uint8Array(2 ** 21));
			controller.enqueue(new Uint8Array(1));
		},
		cancel
	});
	vi.stubGlobal(
		'fetch',
		async () =>
			new Response(stream, { headers: { 'content-type': 'image/jpeg', 'content-length': '1' } })
	);
	await expect(fetchOgJpeg(url, origin)).rejects.toThrow('too large');
	expect(cancel).toHaveBeenCalledOnce();
});

it('rejects large frames and truncated segments before invoking WASM', () => {
	const frame = new Uint8Array([255, 216, 255, 192, 0, 11, 8, 4, 0, 8, 0, 1, 1, 0, 0, 255, 217]);
	expect(() => checkJpeg(frame)).toThrow('frame');
	frame[9] = 4;
	expect(checkJpeg(frame)).toEqual({ width: 1024, height: 1024 });
	frame[5] = 20;
	expect(() => checkJpeg(frame)).toThrow('frame');
});
