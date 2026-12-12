const MAX_BYTES = 2 * 1024 * 1024;

/** Only use trusted, resized JPEG derivatives. Check frame dimensions before decoding. */
export function checkJpeg(bytes: Uint8Array) {
	if (
		bytes.length > MAX_BYTES ||
		bytes[0] !== 255 ||
		bytes[1] !== 216 ||
		bytes.at(-2) !== 255 ||
		bytes.at(-1) !== 217
	)
		throw new Error('Invalid or oversized OG JPEG');
	const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	let offset = 2;
	while (offset + 9 < bytes.length && bytes[offset] === 255) {
		const marker = bytes[offset + 1];
		const length = data.getUint16(offset + 2);
		if (length < 2 || offset + 2 + length > bytes.length) break;
		if (marker === 0xc0 || marker === 0xc2) {
			const height = data.getUint16(offset + 5);
			const width = data.getUint16(offset + 7);
			if (!height || !width || width > 2048 || height > 2048 || width * height > 2_000_000) break;
			return { width, height };
		}
		if (marker === 0xda) break;
		offset += 2 + length;
	}
	throw new Error('Unsupported OG JPEG frame');
}

/** For app-constructed CDN paths only. The origin must be a fixed configuration value. */
export async function fetchOgJpeg(url: URL, allowedOrigin: string): Promise<Uint8Array> {
	if (url.protocol !== 'https:' || url.origin !== allowedOrigin || url.username || url.password)
		throw new Error('Unexpected image origin');
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), 5000);
	try {
		const response = await fetch(url.href, { redirect: 'error', signal: controller.signal });
		if (
			!response.ok ||
			!response.body ||
			response.headers.get('content-type')?.split(';')[0].trim() !== 'image/jpeg' ||
			Number(response.headers.get('content-length')) > MAX_BYTES
		) {
			await response.body?.cancel();
			throw new Error('OG JPEG unavailable');
		}
		const reader = response.body.getReader();
		const bytes = new Uint8Array(MAX_BYTES);
		let size = 0;
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			if (size + value.length > MAX_BYTES) {
				await reader.cancel();
				throw new Error('OG JPEG too large');
			}
			bytes.set(value, size);
			size += value.length;
		}
		return bytes.slice(0, size);
	} finally {
		clearTimeout(timeout);
	}
}
