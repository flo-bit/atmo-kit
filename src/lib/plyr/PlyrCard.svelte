<script lang="ts" module>
	import type { PlyrItem } from './api.js';
	import type { PlyrPlayer } from './player.svelte.js';
	export type PlyrCardProps = {
		player: PlyrPlayer;
		item: PlyrItem | string;
		variant?: 'compact' | 'artwork' | 'vinyl';
		artworkConsent?: boolean;
	};
	function time(s: number) {
		return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
	}
</script>

<script lang="ts">
	import { LoaderCircle, Maximize2, Music, Pause, Play, Shuffle } from '@sketchyicons/svelte';
	import Modal from '../components/Modal.svelte';
	import Icon from '../components/Icon.svelte';
	import IconButton from '../components/IconButton.svelte';
	import Button from '../components/Button.svelte';
	import { parsePlyrLink, type PlyrLink } from './links.js';
	import { safeArtwork } from './api.js';
	let { item, player, variant = 'compact', artworkConsent = false }: PlyrCardProps = $props();
	let expanded = $state(false);
	let expandButton = $state<HTMLButtonElement>();
	const slot = $derived(Symbol(typeof item === 'string' ? item : item.href));
	const data = $derived(typeof item === 'string' ? undefined : item);
	const link = $derived(parsePlyrLink(typeof item === 'string' ? item : (item.href ?? '')));
	const active = $derived(player.item === data && !!data);
	const index = $derived(active ? player.index : 0);
	const song = $derived(data?.tracks[index]);
	const status = $derived(active ? player.status : 'idle');
	const providerOnly = $derived(active && player.providerOnly);
	const trackLink = $derived(song?.href ? parsePlyrLink(song.href) : null);
	const provider = $derived.by(() => {
		if (trackLink?.kind !== 'track') return link;
		if (link?.kind === 'track') return { ...link, embed: trackLink.embed };
		return providerOnly ? trackLink : link;
	});
	let embedded = $state.raw<PlyrLink>();
	const elapsed = $derived(active ? player.position : 0);
	const duration = $derived((active && player.duration) || song?.duration || 0);
	const art = $derived.by(() => {
		const src = song?.artwork;
		if (!src) return;
		if (
			!data?.href &&
			(/^\/(?![\\/])[^\\\s]+$/.test(src) || /^data:image\/(webp|png|jpeg);base64,/.test(src))
		)
			return src;
		if (artworkConsent || active) return safeArtwork(src);
	});
	const playLabel = $derived(
		status === 'playing'
			? 'Pause'
			: status === 'loading'
				? 'Cancel'
				: status === 'error'
					? 'Retry'
					: 'Play'
	);
</script>

{#snippet openLink(target: PlyrLink)}
	<a
		class="text-xs underline underline-offset-2"
		href={target.href}
		target="_blank"
		rel="noreferrer">Open on plyr.fm</a
	>
{/snippet}

{#snippet fallback()}
	{#if provider?.embed}<Button
			size="sm"
			variant="secondary"
			onclick={() => {
				embedded = provider;
				expanded = false;
				player.showEmbed(slot);
			}}>Load plyr.fm player</Button
		>{/if}
	{#if provider}{@render openLink(provider)}{:else}<span>Unavailable</span>{/if}
{/snippet}

{#snippet expand(title: string)}
	<button
		type="button"
		class="expand"
		aria-label={`Expand ${title}`}
		bind:this={expandButton}
		aria-haspopup="dialog"
		onclick={() => (expanded = true)}><Icon img={Maximize2} size={15} /></button
	>
{/snippet}

{#snippet face(view: typeof variant, large: boolean)}
	{#if data && song}
		<div
			class="surface"
			class:vinyl={view === 'vinyl'}
			class:compact={view === 'compact'}
			class:artwork={view === 'artwork'}
		>
			{#if art && view !== 'compact'}<img
					class="wash"
					src={art}
					alt=""
					referrerpolicy="no-referrer"
				/>{/if}
			<div class="hero">
				{#if view !== 'artwork'}<div class="sleeve">
						{#if view === 'vinyl'}<span class="disc" class:spinning={status === 'playing'}
							></span>{/if}
						{#if art}<img class="cover" src={art} alt="" referrerpolicy="no-referrer" />{:else}<span
								class="cover"><Icon img={Music} size={28} /></span
							>{/if}
					</div>{/if}
				<div class="body">
					{#if providerOnly}
						<div class="provider">
							<div class="copy"><strong>{song.title}</strong><span>{song.artist}</span></div>
							<p role="status">This track needs the plyr.fm player.</p>
							{@render fallback()}
							{#if !large}{@render expand(data.title)}{/if}
						</div>
					{:else}
						<div class="details">
							<div class="copy">
								{#if data.kind !== 'track'}<small
										>{data.kind === 'artist' ? 'Latest tracks' : data.title}</small
									>{/if}
								<strong>{song.title}</strong><span>{song.artist}</span>
							</div>
							<IconButton
								label={`${playLabel} ${song.title}`}
								class="rounded-full bg-white text-black shadow-sm hover:bg-base-200 hover:text-black dark:bg-white dark:text-black dark:hover:bg-base-200 dark:hover:text-black"
								onclick={() => player.toggle(data, index)}
								><Icon
									img={status === 'loading' ? LoaderCircle : status === 'playing' ? Pause : Play}
									class={status === 'loading' ? 'motion-safe:animate-spin' : ''}
									fill={status === 'loading' ? 'none' : 'currentColor'}
									size={18}
								/></IconButton
							>
						</div>
						<input
							type="range"
							aria-label={`Seek ${song.title}`}
							aria-valuetext={`${time(elapsed)} of ${time(duration)}`}
							min="0"
							max={duration || 1}
							step="0.1"
							value={elapsed}
							disabled={!active || !player.duration}
							oninput={(event) => player.seek(+event.currentTarget.value)}
							style:--progress={`${duration ? (100 * elapsed) / duration : 0}%`}
						/>
						<div class="tools">
							<span>{time(elapsed)}{duration ? ` / ${time(duration)}` : ''}</span>
							{#if link}<a
									href={link.kind === 'track' ? link.href : trackLink?.href || link.href}
									target="_blank"
									rel="noreferrer">plyr.fm</a
								>{/if}
							{#if data.tracks.length > 1}<button
									aria-label="Shuffle"
									type="button"
									onclick={() => player.shuffle(data)}><Icon img={Shuffle} size={16} /></button
								>{/if}
							{#if !large}{@render expand(data.title)}{/if}
						</div>
					{/if}
				</div>
			</div>
			{#if status === 'error'}<div role="alert">
					Playback failed. {#if link}{@render fallback()}{/if}
				</div>{/if}
			{#if data.kind !== 'track'}<div class="queue">
					{#each data.tracks as track, i (i)}
						<button
							type="button"
							aria-current={index === i ? 'true' : undefined}
							disabled={providerOnly && index === i}
							aria-label={providerOnly && index === i
								? `${track.title} by ${track.artist} requires the plyr.fm player`
								: `${index === i ? playLabel : 'Play'} ${track.title} by ${track.artist}`}
							onclick={() => player.toggle(data, i)}
						>
							<span>{i === index && status === 'playing' ? 'Ⅱ' : i + 1}</span><b>{track.title}</b
							><span>{track.artist}</span>{#if track.duration}<small>{time(track.duration)}</small
								>{/if}
						</button>{/each}
				</div>{/if}
		</div>
	{/if}
{/snippet}

{#if player.embed === slot && embedded?.embed}
	<div class="flex h-full min-h-32 flex-col items-center gap-2">
		<iframe
			title="plyr.fm player"
			src={embedded.embed}
			referrerpolicy="no-referrer"
			class="min-h-0 w-full flex-1 rounded-panel"
		></iframe>
		{@render openLink(embedded)}
	</div>
{:else if data && song && player.supports(data)}
	<div class="shell">{@render face(variant, false)}</div>
	<Modal
		bind:open={expanded}
		title={data.title || song.title}
		class="overflow-hidden border-0 p-0 sm:p-0 [&>header]:absolute [&>header]:top-3 [&>header]:right-3 [&>header]:z-10 [&>header]:mb-0 [&>header>button]:m-0 [&>header>button]:size-10 [&>header>button]:rounded-full [&>header>button]:bg-black/65 [&>header>button]:text-white [&>header>button:focus-visible]:outline-white [&>header>button:hover]:bg-black/85 [&>header>div]:sr-only"
		onCloseAutoFocus={(event) => {
			event.preventDefault();
			expandButton?.focus({ preventScroll: true });
		}}
	>
		<div class="shell big">
			{@render face(variant === 'artwork' && art ? 'artwork' : 'vinyl', true)}
		</div>
	</Modal>
{:else}
	<div class="grid h-full min-h-32 place-items-center content-center gap-2 text-sm">
		{#if data && !song}<span>No public tracks</span>{/if}
		{@render fallback()}
	</div>
{/if}

<style>
	.shell {
		container-type: size;
		height: 100%;
		min-height: 136px;
		isolation: isolate;
	}
	.big {
		height: min(100dvh - 3rem, 125vw, 540px);
		min-height: 0;
	}
	.big:has(.queue) {
		height: min(100dvh - 3rem, 150vw, 620px);
	}
	.big .surface {
		border-radius: 0;
		padding-top: 56px;
	}
	.big .hero {
		flex: none;
	}
	.big .queue {
		display: block;
		overscroll-behavior: contain;
	}
	.big .surface.vinyl::after {
		background: linear-gradient(#0003, #000b 65%);
	}
	.big .surface.artwork::after {
		background: linear-gradient(transparent, #000a 75%, #000d);
	}
	.big .surface.artwork:has(.queue)::after {
		background: linear-gradient(#0002, #000b 35%, #000d);
	}
	.big [role='alert'] {
		inset: 0 60px auto 0;
		min-height: 56px;
		background: #000a;
	}
	.surface {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		height: 100%;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 12px;
		padding: clamp(12px, 5cqi, 24px);
		border-radius: var(--atmo-radius-panel, 20px);
		background: var(--base-900);
		color: white;
		font-size: 14px;
		line-height: 1.2;
	}
	.compact {
		background: var(--base-100);
		color: var(--base-950);
	}
	:global(.dark) .compact {
		background: var(--base-900);
		color: var(--base-50);
	}
	.wash,
	.surface:not(.compact)::after {
		position: absolute;
		inset: 0;
		z-index: -1;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.vinyl .wash {
		filter: blur(24px);
		transform: scale(1.3);
	}
	.surface:not(.compact)::after {
		content: '';
		background: linear-gradient(#0003, #000b);
	}
	.surface.artwork::after {
		background: linear-gradient(transparent, #0003 25%, #000c 80%);
	}
	.artwork {
		justify-content: end;
	}
	.hero,
	.details,
	.tools,
	.queue button {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.hero {
		gap: clamp(12px, 5cqi, 28px);
	}
	.body,
	.copy,
	.queue button b {
		flex: 1;
		min-width: 0;
	}
	.copy > *,
	.queue button > * {
		display: block;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.copy strong {
		font-size: clamp(16px, 5cqi, 24px);
		letter-spacing: -0.03em;
		line-height: 1.25;
	}
	.copy span,
	.copy small,
	.queue button span {
		opacity: 0.8;
	}
	.provider {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px 12px;
		font-size: 13px;
	}
	.provider .copy,
	.provider p {
		flex-basis: 100%;
	}
	@container (height < 200px) or (width < 310px) {
		.provider .copy,
		.provider .expand {
			display: none;
		}
		.surface:has(.provider) .sleeve {
			display: none;
		}
	}
	.tools {
		font-size: 11px;
		font-variant-numeric: tabular-nums;
		gap: 4px;
	}
	.tools span {
		margin-right: auto;
		opacity: 0.8;
	}
	.expand,
	.tools button,
	.tools a {
		min-width: 28px;
		min-height: 28px;
		display: grid;
		place-items: center;
		cursor: pointer;
	}
	a:hover {
		text-decoration: underline;
	}
	input {
		width: 100%;
		height: 20px;
		display: block;
		margin: 4px 0 0;
		appearance: none;
		background: linear-gradient(
				to right,
				currentColor var(--progress),
				color-mix(in srgb, currentColor 30%, transparent) 0
			)
			center/100% 3px no-repeat;
		cursor: pointer;
	}
	input:disabled {
		cursor: default;
	}
	input::-webkit-slider-thumb {
		appearance: none;
		background: currentColor;
		border-radius: 100%;
		width: 10px;
		height: 10px;
	}
	input:disabled::-webkit-slider-thumb {
		opacity: 0;
	}
	.sleeve {
		position: relative;
		width: min(25cqi, 68cqb, 128px);
		aspect-ratio: 1;
		flex: none;
	}
	.vinyl .sleeve {
		width: min(30cqi, 68cqb, 210px);
		margin-right: min(10cqi, 23cqb, 70px);
	}
	.cover,
	.disc {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		border-radius: 6%;
		box-shadow: 0 6px 20px #0005;
		display: grid;
		place-items: center;
		background: var(--base-700);
		color: white;
	}
	.disc {
		left: 34%;
		z-index: -1;
		border-radius: 50%;
		background:
			repeating-radial-gradient(transparent 0 1px, #fff1 1px 2px),
			conic-gradient(#101010, #333, #080808, #222, #070707, #333, #101010);
	}
	@media (prefers-reduced-motion: no-preference) {
		.spinning {
			animation: spin 4s infinite linear;
		}
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	.queue {
		overflow: auto;
		min-height: 0;
		scrollbar-width: thin;
	}
	.queue button {
		width: 100%;
		padding: 11px 4px;
		cursor: pointer;
		font-size: 13px;
		border-top: 1px solid color-mix(in srgb, currentColor 15%, transparent);
		text-align: left;
	}
	.queue button:disabled {
		cursor: default;
	}
	.queue button span:first-child {
		width: 18px;
	}
	.queue button span:nth-child(3) {
		max-width: 35%;
	}
	.queue button:hover,
	.queue button[aria-current] {
		background: color-mix(in srgb, currentColor 9%, transparent);
	}
	.queue button:focus-visible {
		outline-offset: -2px;
	}
	[role='alert'] {
		position: absolute;
		inset: 0 0 auto;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 5px;
		flex-wrap: wrap;
		padding: 4px;
		background: var(--base-950);
		color: white;
		font-size: 12px;
	}
	@container (height < 230px) {
		.queue {
			display: none;
		}
		.surface {
			padding: 12px;
		}
		.vinyl .sleeve {
			width: min(29cqi, 65cqb);
		}
	}
	@container (width < 310px) {
		.compact .sleeve {
			display: none;
		}
		.tools {
			gap: 0;
		}
		.copy span {
			font-size: 12px;
		}
		.surface {
			padding: 12px;
		}
		.vinyl .sleeve {
			display: none;
		}
	}
	@container (height >= 420px) {
		.big .vinyl .sleeve {
			width: min(62cqi, 53cqb);
			margin-right: min(21cqi, 18cqb);
		}
		.big .vinyl:has(.queue) .sleeve {
			width: min(55cqi, 33cqb);
			margin-right: min(19cqi, 11cqb);
		}
	}
	@container (height < 420px) {
		.big .surface.vinyl::after {
			background: #0009;
		}
		.big .vinyl .hero {
			flex-direction: row;
		}
		.big .surface.vinyl .sleeve {
			display: block;
			width: min(26cqi, 42cqb);
			margin-right: min(9cqi, 14cqb);
		}
		.big .surface {
			padding: 56px 16px 12px;
		}
		.big .hero {
			gap: 12px;
		}
	}
	@container (aspect-ratio < 1.32) and (height >= 260px) {
		.vinyl .hero {
			flex-direction: column;
		}
		.vinyl .sleeve {
			display: block;
			width: min(53cqi, 45cqb);
			margin-right: min(18cqi, 15cqb);
		}
		.body {
			width: 100%;
		}
		.vinyl:has(.queue) .sleeve {
			width: min(45cqi, 33cqb);
			margin-right: min(15cqi, 11cqb);
		}
	}
</style>
