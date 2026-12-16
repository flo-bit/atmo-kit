// The open book leans a little toward the pointer, as one object. Everything here is plain
// arithmetic so the book can turn pointer positions back into places on its flat paper.

/** How far the book leans at most, in degrees, around its vertical and horizontal axis. */
export const BOOK_TILT = { x: 4, y: 3, perspective: 1800 } as const;

type Point = { x: number; y: number };

/** The CSS transform of a book leaning toward `x`, `y`, both from -1 to 1. Empty when flat. */
export function tiltTransform(x: number, y: number) {
	if (!x && !y) return '';
	return `rotateX(${(-y * BOOK_TILT.y).toFixed(3)}deg) rotateY(${(x * BOOK_TILT.x).toFixed(3)}deg)`;
}

function terms(x: number, y: number) {
	const a = (-y * BOOK_TILT.y * Math.PI) / 180,
		b = (x * BOOK_TILT.x * Math.PI) / 180;
	// A point (u, v) of the flat book, from its centre, ends up at (A·u, B·u + C·v, D·u + E·v).
	return {
		A: Math.cos(b),
		B: Math.sin(b) * Math.sin(a),
		C: Math.cos(a),
		D: -Math.sin(b) * Math.cos(a),
		E: Math.sin(a)
	};
}

/** Where a point of the flat book is seen once the book leans. `centre` is the book's middle. */
export function projectTilt(point: Point, centre: Point, x: number, y: number): Point {
	if (!x && !y) return point;
	const { A, B, C, D, E } = terms(x, y),
		u = point.x - centre.x,
		v = point.y - centre.y,
		s = BOOK_TILT.perspective / (BOOK_TILT.perspective - (D * u + E * v));
	return { x: centre.x + A * u * s, y: centre.y + (B * u + C * v) * s };
}

/** The point of the flat book that is seen at `point` while the book leans. */
export function unprojectTilt(point: Point, centre: Point, x: number, y: number): Point {
	if (!x && !y) return point;
	const { A, B, C, D, E } = terms(x, y),
		P = BOOK_TILT.perspective,
		sx = point.x - centre.x,
		sy = point.y - centre.y;
	// sx·(P − Z) = P·X and sy·(P − Z) = P·Y, linear in u and v.
	const m = P * A + sx * D,
		n = sx * E,
		o = P * B + sy * D,
		q = P * C + sy * E,
		det = m * q - n * o;
	if (!det) return point;
	return {
		x: centre.x + (sx * P * q - n * sy * P) / det,
		y: centre.y + (m * sy * P - o * sx * P) / det
	};
}

type OrientationAsk = { requestPermission?: () => Promise<string> };

/** Whether the tilt of the device can be read here at all: a secure page on a device that reports it. */
export function stickerOrientationAvailable() {
	return (
		typeof window !== 'undefined' && window.isSecureContext && 'DeviceOrientationEvent' in window
	);
}

/**
 * Asks for the device's tilt where a browser wants to be asked (iOS). Call it from a tap or a
 * click of your own: the kit never asks by itself. Resolves `true` when a `StickerBook` with
 * `orientation` can follow the device, also where no permission is needed.
 */
export async function requestStickerOrientation() {
	if (!stickerOrientationAvailable()) return false;
	const ask = (DeviceOrientationEvent as unknown as OrientationAsk).requestPermission;
	if (typeof ask !== 'function') return true;
	try {
		return (await ask.call(DeviceOrientationEvent)) === 'granted';
	} catch {
		return false;
	}
}

/**
 * Follows the device's tilt from how it is held when reading starts. `aim` gets both axes
 * from -1 to 1, only when they change noticeably. Adds no listener outside a secure context
 * and never asks for permission: without it, no events arrive and nothing happens.
 */
export function followOrientation(aim: (x: number, y: number) => void) {
	if (!stickerOrientationAvailable()) return () => {};
	let base: { beta: number; gamma: number } | undefined,
		x = 0,
		y = 0,
		last = 0;
	function turned(event: DeviceOrientationEvent) {
		const { beta, gamma } = event;
		if (beta === null || gamma === null) return;
		base ??= { beta, gamma };
		let db = beta - base.beta,
			dg = gamma - base.gamma;
		// A new way of holding the phone becomes the resting one after a few seconds.
		base.beta += db * 0.004;
		base.gamma += dg * 0.004;
		// Past a quarter turn the angles wrap. Start again from there.
		if (Math.abs(db) > 60 || Math.abs(dg) > 60) {
			base = { beta, gamma };
			db = dg = 0;
		}
		const angle =
			screen.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 0;
		const [h, v] =
			angle === 90
				? [db, -dg]
				: angle === 270 || angle === -90
					? [-db, dg]
					: angle === 180
						? [-dg, -db]
						: [dg, db];
		const nx = Math.max(-1, Math.min(1, h / 20)),
			ny = Math.max(-1, Math.min(1, v / 20));
		// Sensors never rest. Small changes are not worth a repaint, nor are sixty a second.
		if (Math.abs(nx - x) < 0.06 && Math.abs(ny - y) < 0.06) return;
		if (event.timeStamp - last < 60) return;
		last = event.timeStamp;
		x = nx;
		y = ny;
		aim(x, y);
	}
	window.addEventListener('deviceorientation', turned);
	return () => window.removeEventListener('deviceorientation', turned);
}
