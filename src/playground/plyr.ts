import { browser } from '$app/env';
import type { PlyrItem, PlyrTrack } from '#lib/plyr-data.js';
import coast from './assets/coast.webp';
import forest from './assets/forest.webp';
import dusk from './assets/poster-dusk.webp';

// Vite's production client resolves bundled images against import.meta.url.
// Keep these local fixtures root-relative, just like dev and SSR.
function localArtwork(src: string) {
	return browser && src.startsWith(`${location.origin}/`) ? src.slice(location.origin.length) : src;
}

const tracks = [
	{ title: 'Sea Glass', artist: 'June Vale', artwork: localArtwork(coast), duration: 18 },
	{ title: 'Understory', artist: 'Moss Radio', artwork: localArtwork(forest), duration: 12 },
	{ title: 'After Hours', artist: 'June Vale', artwork: localArtwork(dusk), duration: 16 }
];
export const single: PlyrItem = { kind: 'track', title: tracks[0].title, tracks: [tracks[0]] };
export const second: PlyrItem = { kind: 'track', title: tracks[1].title, tracks: [tracks[1]] };
export const album: PlyrItem = {
	kind: 'album',
	title: 'Late Light',
	tracks: [tracks[2], tracks[0]]
};
export const playlist: PlyrItem = { kind: 'playlist', title: 'Field notes', tracks };
export const artist: PlyrItem = {
	kind: 'artist',
	title: 'June Vale',
	tracks: [tracks[0], tracks[2]]
};

// A quiet arpeggio encoded as mono PCM, generated only on play.
export function localAudio(track: PlyrTrack) {
	const rate = 16000,
		bytes = rate * (track.duration ?? 12) * 2;
	const buffer = new ArrayBuffer(44 + bytes),
		view = new DataView(buffer);
	const write = (offset: number, s: string) =>
		new Uint8Array(buffer, offset, s.length).set(new TextEncoder().encode(s));
	write(0, 'RIFF');
	view.setUint32(4, bytes + 36, true);
	write(8, 'WAVEfmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, rate, true);
	view.setUint32(28, rate * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	write(36, 'data');
	view.setUint32(40, bytes, true);
	const root = 220 + tracks.findIndex((t) => t.title === track.title) * 55;
	for (let i = 0; i < bytes / 2; i++) {
		const t = i / rate,
			note = Math.floor(t * 2),
			phase = t % 0.5;
		const frequency = root * [1, 1.5, 2, 1.25, 1.5, 2, 2.25, 1.5][note % 8];
		view.setInt16(
			44 + 2 * i,
			2800 *
				Math.sin(2 * Math.PI * phase * frequency) *
				Math.sin(Math.PI * phase * 2) *
				Math.exp(-5 * phase),
			true
		);
	}
	return new Blob([buffer], { type: 'audio/wav' });
}
