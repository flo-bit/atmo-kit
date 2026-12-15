import { delivery, type PlyrItem, type PlyrTrack } from './api.js';

export type PlyrPolicy = {
	/** Explicit host opt-in to the provider's public playback service. */
	publicPlayback?: boolean;
	/** For local, app-owned fixtures without provider links. */
	localAudio?: (track: PlyrTrack) => Blob;
};

/** One per host, not per card or dialog. Safe to construct during SSR. */
export class PlyrPlayer {
	item = $state.raw<PlyrItem>();
	index = $state(0);
	status = $state<'idle' | 'loading' | 'playing' | 'paused' | 'error'>('idle');
	position = $state(0);
	duration = $state(0);
	embed = $state<symbol>();
	providerOnly = $state(false);
	#audio?: HTMLAudioElement;
	#request?: AbortController;
	#blob?: string;
	#order: number[] = [];
	#policy: PlyrPolicy;
	constructor(policy: PlyrPolicy = {}) {
		this.#policy = policy;
	}
	supports(item: PlyrItem) {
		return item.href ? !!this.#policy.publicPlayback : !!this.#policy.localAudio;
	}
	#release() {
		this.providerOnly = false;
		this.#request?.abort();
		this.#request = undefined;
		const audio = this.#audio;
		this.#audio = undefined;
		if (audio) {
			audio.pause();
			audio.removeAttribute('src');
			audio.load();
		}
		if (this.#blob) URL.revokeObjectURL(this.#blob);
		this.#blob = undefined;
		this.position = this.duration = 0;
	}
	destroy() {
		this.#release();
		this.item = undefined;
		this.status = 'idle';
		this.embed = undefined;
		this.#order = [];
		this.index = 0;
	}
	showEmbed(id: symbol) {
		this.destroy();
		this.embed = id;
	}
	seek(seconds: number) {
		if (this.#audio && this.duration && Number.isFinite(seconds))
			this.position = this.#audio.currentTime = Math.max(0, Math.min(this.duration, seconds));
	}
	async toggle(item: PlyrItem, index = 0) {
		if (this.item === item && this.index === index) {
			if (this.status === 'loading') {
				this.destroy();
				return;
			}
			const audio = this.#audio;
			if (audio && this.status === 'playing') {
				audio.pause();
				this.status = 'paused';
				return;
			}
			if (audio && this.status === 'paused') {
				this.status = 'loading';
				try {
					await audio.play();
				} catch {
					if (this.#audio === audio) this.status = 'error';
				}
				return;
			}
		}
		this.#order = item.tracks.map((_, i) => i).slice(index);
		await this.#next(item);
	}
	shuffle(item: PlyrItem) {
		this.#order = item.tracks.map((_, i) => i);
		for (let i = this.#order.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[this.#order[i], this.#order[j]] = [this.#order[j], this.#order[i]];
		}
		return this.#next(item);
	}
	async #next(item: PlyrItem) {
		const index = this.#order.shift();
		if (index === undefined || !item.tracks[index]) return;
		this.#release();
		this.embed = undefined;
		this.item = item;
		this.index = index;
		this.status = 'loading';
		const song = item.tracks[index];
		const request = (this.#request = new AbortController());
		const { signal } = request;
		try {
			let source: string;
			if (item.href && this.#policy.publicPlayback) {
				const url = await delivery(song, signal);
				if (signal.aborted) return;
				if (url === null) {
					this.status = 'idle';
					this.providerOnly = true;
					return;
				}
				source = url;
			} else if (!item.href && !song.href && this.#policy.localAudio) {
				source = this.#blob = URL.createObjectURL(this.#policy.localAudio(song));
			} else throw new Error('Playback not enabled');
			const audio = (this.#audio = new Audio());
			audio.preload = 'none';
			audio.crossOrigin = 'anonymous';
			audio.addEventListener(
				'playing',
				() => {
					this.status = 'playing';
				},
				{ signal }
			);
			audio.addEventListener(
				'pause',
				() => {
					if (!audio.ended && this.status !== 'error') this.status = 'paused';
				},
				{ signal }
			);
			audio.addEventListener(
				'durationchange',
				() => {
					this.duration = Number.isFinite(audio.duration) ? audio.duration : 0;
				},
				{ signal }
			);
			audio.addEventListener(
				'timeupdate',
				() => {
					this.position = audio.currentTime;
				},
				{ signal }
			);
			audio.addEventListener(
				'error',
				() => {
					this.status = 'error';
				},
				{ signal }
			);
			audio.addEventListener(
				'ended',
				() => {
					if (this.#order.length) void this.#next(item);
					else this.destroy();
				},
				{ signal }
			);
			audio.src = source;
			await audio.play();
		} catch {
			if (!signal.aborted) this.status = 'error';
		}
	}
}
