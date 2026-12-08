/**
 * Pure browser-safe atproto helpers used by the UI components. Does not depend
 * on any session/client state — those flow through the EditorAdapter.
 */

const services = {
	appview: 'https://public.api.bsky.app',
	cdn: 'https://cdn.bsky.app'
};

/** Configure shared event components before rendering on the server and in the browser. */
export function configureAtproto(options: { appview?: string; cdn?: string }): void {
	if (options.appview) services.appview = options.appview.replace(/\/+$/, '');
	if (options.cdn) services.cdn = options.cdn.replace(/\/+$/, '');
}

export function appviewUrl(): string {
	return services.appview;
}

export function cdnUrl(): string {
	return services.cdn;
}

export function getCDNImageBlobUrl({
	did,
	blob,
	format = 'webp'
}: {
	did: string;
	blob: {
		$type: 'blob';
		ref: { $link: string };
	};
	format?: 'webp' | 'jpeg' | 'png';
}) {
	return `${services.cdn}/img/feed_thumbnail/plain/${did}/${blob.ref.$link}@${format}`;
}

/**
 * Shrinks an image to at most `maxSize` bytes and `maxDimension` pixels a side, as WebP. One
 * that is small enough already is returned as it is, unless `accept` lists the types a server
 * takes and the file's is not among them: then it is re-encoded as WebP too.
 */
export function compressImage(
	file: File | Blob,
	maxSize: number = 900 * 1024,
	maxDimension: number = 2048,
	accept?: readonly string[]
): Promise<{
	blob: Blob;
	aspectRatio: { width: number; height: number };
}> {
	return new Promise((resolve, reject) => {
		const img = new Image();
		const reader = new FileReader();

		reader.onload = (e) => {
			if (!e.target?.result) {
				return reject(new Error('Failed to read file.'));
			}
			img.src = e.target.result as string;
		};

		reader.onerror = (err) => reject(err);
		reader.readAsDataURL(file);

		img.onload = () => {
			let width = img.width;
			let height = img.height;

			if (file.size <= maxSize && (!accept || accept.includes(file.type))) {
				return resolve({ blob: file, aspectRatio: { width, height } });
			}

			if (width > maxDimension || height > maxDimension) {
				if (width > height) {
					height = Math.round((maxDimension / width) * height);
					width = maxDimension;
				} else {
					width = Math.round((maxDimension / height) * width);
					height = maxDimension;
				}
			}

			const canvas = document.createElement('canvas');
			canvas.width = width;
			canvas.height = height;
			const ctx = canvas.getContext('2d');
			if (!ctx) return reject(new Error('Failed to get canvas context.'));
			ctx.drawImage(img, 0, 0, width, height);

			let quality = 0.9;

			function attemptCompression() {
				canvas.toBlob(
					(blob) => {
						if (!blob) return reject(new Error('Compression failed.'));
						if (blob.size <= maxSize || quality < 0.3) {
							resolve({ blob, aspectRatio: { width, height } });
						} else {
							quality -= 0.1;
							attemptCompression();
						}
					},
					'image/webp',
					quality
				);
			}

			attemptCompression();
		};

		img.onerror = (err) => reject(err);
	});
}
