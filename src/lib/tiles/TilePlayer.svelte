<script lang="ts" module>
	import type { TileHost } from './host.js';
	import type { TileAtproto, TileWriteDescription } from './atproto.js';
	import type { TilePointer } from './pointer.js';
	import type { TilePresentation } from './sizing.js';
	import type { TileSupport } from './support.js';
	import type { TileTheme } from './theme.js';

	/** The account whose tile this is, as the app knows it. */
	export type TileAuthor = {
		did: string;
		handle?: string;
		/** The author's profile in this app. */
		href?: string;
	};

	export type TilePlayerProps = {
		/** Which tile: `parseTilePointer()` of what the app found. Its DID is the one loaded and named. */
		pointer: TilePointer;
		title?: string;
		description?: string;
		image?: string;
		/** Handle and profile link for the author line. Ignored unless its DID is the pointer's. */
		author?: TileAuthor;
		/** The app's moderation verdict: false and the tile cannot be started. */
		playable?: boolean;
		/** Why it cannot be played, e.g. "Blocked account". */
		reason?: string;
		/** A content warning: the picture is covered and playing takes one more click. */
		warning?: string;
		/**
		 * How a tile opens: in place, or over the page. In place, a tile whose manifest says it
		 * needs more room than there is opens over the page all the same.
		 */
		presentation?: TilePresentation;
		/** Whether a tile may cover the page at all when `presentation` is `inline`. */
		allowFullscreen?: boolean;
		/**
		 * A small card for tight places, such as a chat: the picture, the title and the author
		 * on one row, 56 pixels high. It opens the tile over the page and stays in place
		 * meanwhile; `presentation`, `allowFullscreen`, `chrome` and `top` do not apply.
		 */
		compact?: boolean;
		/** Height of the app's own bars, in pixels: a tile in place is capped to the window less this. */
		chrome?: number;
		/**
		 * Where the bar of a tile in place stops when the page scrolls: the height of whatever the
		 * app keeps at the top of the window, in pixels or as a CSS length. The bar stays on
		 * screen for as long as any of the tile is.
		 */
		top?: number | string;
		/**
		 * Refuse a tile whose record is no longer the one the pointer's CID names. Off by default:
		 * the tile runs as it is now, and its bar says that it changed.
		 */
		pin?: boolean;
		/** Shared loader and limits; `defaultTileHost()` unless given. */
		host?: TileHost;
		/** What the browser can do; detected unless given. */
		support?: TileSupport;
		/**
		 * The theme a running tile is told over tp-data (`{ theme }`), and again whenever it
		 * changes. Read from the page where the tile runs unless given; what is given replaces
		 * what is read. `false`: no theme is sent.
		 */
		theme?: Partial<TileTheme> | false;
		/** One stable request per keyed player. Validate every untrusted tp-data payload in the app. */
		dataRequest?: { payload: unknown; onPayload: (payload: unknown) => void };
		/** Opt into tp-atproto for a pinned tile on a host with a matching network policy. */
		atproto?: TileAtproto;
		/** A pinned connected page, started on mount without a poster, player controls or sizing. */
		viewport?: boolean;
		/** Start once on mount, unless blocked or under a content warning. */
		autoplay?: boolean;
		onerror?: (message: string) => void;
		onplay?: () => void;
		/** Once per viewport mount after load and the first tp-atproto handshake, not a paint signal. */
		onready?: () => void;
		onstop?: () => void;
		class?: string;
	};
</script>

<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import { attachAtproto, pinnedTile, policyInputs, validPolicy } from './atproto.js';
	import TileConfirmation from './TileConfirmation.svelte';
	import { Blocks, EyeOff, Maximize2, Minimize2, Play, X } from '@sketchyicons/svelte';
	import type {
		ProtocolEvent,
		Tile,
		TileErrorEvent,
		TileLoadErrorEvent,
		StoppedEvent
	} from '@dasl/tile-loader';
	import Icon from '../components/Icon.svelte';
	import IconButton from '../components/IconButton.svelte';
	import { action, focus, hoverRecess, line, muted, recess } from '../styles.js';
	import { safeHttpUrl } from '../urls.js';
	import { cn } from '../utils.js';
	import { tileHistory } from './history.js';
	import { declareOwnScrolling } from './own-scroll.js';
	import { defaultTileHost, type TileToolkit } from './host.js';
	import {
		TILE_COMPACT_HEIGHT,
		needsFullscreen,
		tileLimits,
		tilePresentation,
		tileStartSize
	} from './sizing.js';
	import { tileProblem, tileSupport } from './support.js';
	import { cleanTileTheme, readTileTheme, watchTileTheme } from './theme.js';

	let {
		pointer,
		title,
		description,
		image,
		author,
		playable = true,
		reason,
		warning,
		presentation = 'inline',
		allowFullscreen = true,
		compact = false,
		chrome = 0,
		top = 0,
		pin = false,
		host = defaultTileHost(),
		support = tileSupport(),
		theme,
		dataRequest,
		atproto,
		viewport = false,
		autoplay = false,
		onerror,
		onplay,
		onready,
		onstop,
		class: className
	}: TilePlayerProps = $props();

	// The account named is the one in the pointer, whatever the app passed beside it.
	let known = $derived(author?.did === pointer.did ? author : undefined);
	let handle = $derived(known?.handle && known.handle !== 'handle.invalid' ? known.handle : '');
	let byline = $derived(handle ? `@${handle}` : pointer.did);
	let profile = $derived(known?.href && /^\/(?!\/)/.test(known.href) ? known.href : undefined);
	// The card's words and picture are the poster's, who need not be the tile's author. Once
	// the tile has loaded it goes by the name in its own manifest.
	let heading = $derived(title?.trim() || 'Mini-app');
	let tileName = $state('');
	let name = $derived(tileName || 'this mini-app');

	let phase = $state<'idle' | 'running'>('idle');
	let loading = $state(false);
	let mode = $state<TilePresentation>('inline');
	let problem = $state<string>();
	let changed = $state(false);
	let collapsible = $state(false);
	let acknowledged = $state(false);
	let failed = $state<string>();
	let reserved = $state(160);

	let covered = $derived(Boolean(warning) && !acknowledged);
	// A compact card has no room for a tile in place: it always opens over the page.
	let opens = $derived<TilePresentation>(compact ? 'fullscreen' : presentation);
	let picture = $derived(covered || image === failed ? undefined : safeHttpUrl(image));

	let root = $state<HTMLDivElement>();
	let shell = $state<HTMLDialogElement>();
	let bar = $state<HTMLElement>();
	let box = $state<HTMLDivElement>();
	let prompts = $state<HTMLDivElement>();
	let playButton = $state<HTMLButtonElement | null>(null);
	let stopButton = $state<HTMLButtonElement | HTMLAnchorElement | null>(null);

	const uid = $props.id();
	const key = {};
	let attempt = 0;
	let notifiedReady = false;
	let end: (() => void) | undefined;
	let retheme: (() => void) | undefined;
	let relimit: ((restore?: boolean) => void) | undefined;
	let modal = false;
	let overflow: string | undefined;
	// The page's history: the entry of a tile over the page, and whatever the tile adds itself.
	const past = tileHistory();
	let tracked = false;
	let entry: string | undefined;
	let topping: ReturnType<typeof setInterval> | undefined;

	let confirmation = $state.raw<{
		text: TileWriteDescription;
		account: string;
		space?: string;
		answer: (allow: boolean) => void;
	}>();
	function confirmWrite(
		text: TileWriteDescription,
		account: string,
		space: string | undefined,
		signal: AbortSignal
	) {
		return new Promise<boolean>((resolve) => {
			if (signal.aborted || confirmation || document.hidden) return resolve(false);
			const cancel = () => answer(false);
			function answer(allow: boolean) {
				signal.removeEventListener('abort', cancel);
				document.removeEventListener('visibilitychange', cancel);
				confirmation = undefined;
				resolve(allow && !document.hidden && !signal.aborted);
			}
			confirmation = { text, account, space, answer };
			signal.addEventListener('abort', cancel, { once: true });
			document.addEventListener('visibilitychange', cancel, { once: true });
		});
	}

	let runningHost: TileHost | undefined;
	let unwatchViewport: (() => void) | undefined;
	// Keep the sign-in cooldown across frame replacements, including viewport resume.
	const signInGate = { retryAt: 0 };
	let updateContext: ReturnType<typeof attachAtproto> | undefined;
	const binding = () =>
		JSON.stringify([
			pointer.uri,
			pointer.cid,
			pointer.did,
			pointer.rkey,
			viewport,
			atproto?.network,
			atproto?.trustedEventAuthor,
			atproto?.trustedTilePublisher,
			atproto?.account,
			atproto?.params.space,
			atproto?.params.record
		]);
	// Never move a request to another frame or re-arm it on a second listen().
	let request = untrack(() => dataRequest);
	let requested = false;
	$effect(() => {
		if (dataRequest !== request) request = undefined;
	});
	let startedWith: string | undefined;
	$effect(() => {
		const policy = atproto;
		const identity = binding();
		const currentHost = host;
		const valid = !policy || validPolicy(policy, host.network, pointer.did);
		const inputs = policy && valid ? policyInputs(policy) : undefined;
		untrack(() => {
			if (!runningHost) return;
			if (runningHost !== currentHost || startedWith !== identity || !valid) void stop();
			else if (policy) updateContext?.(policy, inputs);
		});
	});
	onMount(() => {
		if (viewport && (covered || !playable || !atproto)) {
			problem = reason || tileProblem('isolation');
			onerror?.(problem);
		} else if ((viewport || autoplay) && !covered) play();
	});

	function play() {
		if (!playable || phase === 'running') return;
		problem = undefined;
		if (!support.supported) {
			problem = tileProblem('unsupported');
			onerror?.(problem);
			return;
		}
		if (atproto && (!validPolicy(atproto, host.network, pointer.did) || !pinnedTile(pointer))) {
			problem = tileProblem('isolation');
			onerror?.(problem);
			return;
		}
		runningHost = host;
		startedWith = binding();
		void start();
	}

	// Past a content warning, the keyboard goes on to what it uncovered.
	function reveal() {
		acknowledged = true;
		void tick().then(() => playButton?.focus({ preventScroll: true }));
	}

	/** A manifest's name is its author's writing: one line of plain text, and not too long. */
	const manifestName = (value: unknown) =>
		typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 60) : '';

	// The theme a running tile is told: the app's, over what the page shows where it runs.
	const themeNow = () =>
		theme === false || !box
			? undefined
			: cleanTileTheme({ ...readTileTheme(box), ...(theme ?? {}) });
	$effect(() => {
		void JSON.stringify(theme);
		untrack(() => retheme?.());
	});

	const inlineLimits = () =>
		tileLimits({
			width: box?.clientWidth ?? 0,
			viewportHeight: window.innerHeight,
			chrome: chrome + (bar?.offsetHeight ?? 0)
		});
	const limitsNow = () =>
		modal
			? tileLimits({
					width: box?.clientWidth ?? 0,
					viewportHeight: box?.clientHeight ?? 0,
					fullscreen: true
				})
			: inlineLimits();

	async function start() {
		const mine = ++attempt;
		// The frame takes the card's place at the card's height until the tile says its own.
		reserved = Math.max(160, (root?.offsetHeight ?? 0) - 40);
		phase = 'running';
		loading = true;
		changed = false;
		tileName = '';
		collapsible = false;
		// A compact card's tile is never laid out in the page, not even while it waits for the
		// history of one stopped just before to be put back.
		mode = compact ? 'fullscreen' : 'inline';
		// Others make room before this one takes any.
		host.begin(key, (unwind) => stop(undefined, { refocus: false, unwind }));
		onplay?.();
		await tick();
		if (mine !== attempt || (!viewport && !shell)) return;
		// From here on, what is added to the history is taken back when the tile stops.
		await past.begin();
		if (mine !== attempt) return void past.end();
		tracked = true;
		if (viewport) {
			watchViewport();
			return;
		}
		if (opens === 'fullscreen') enter();
		else stopButton?.focus({ preventScroll: true });
		await launch(mine);
	}

	// Keep the route and host registration while the tab is away. Only the frame and
	// its protocol session expire. Returning starts a new pinned load, not a replay.
	function watchViewport() {
		let paused = true;
		let away: ReturnType<typeof setTimeout> | undefined;
		const pause = () => {
			paused = true;
			attempt++;
			end?.();
			end = undefined;
		};
		const watch = () => {
			clearTimeout(away);
			host.seen(key, !document.hidden);
			if (document.hidden) {
				if (paused) return;
				if (loading) pause();
				else away = setTimeout(pause, support.contained ? host.closeAfterHidden : host.closeAfter);
			} else if (paused) {
				paused = false;
				loading = true;
				void launch(++attempt);
			}
		};
		document.addEventListener('visibilitychange', watch);
		unwatchViewport = () => {
			clearTimeout(away);
			document.removeEventListener('visibilitychange', watch);
		};
		watch();
	}

	async function launch(mine: number) {
		try {
			const { tile, kit } = await host.load(pointer, { pinned: !!atproto || pin });
			if (mine !== attempt || (!viewport && !shell) || !box) return;
			// The pointer names the record as it was posted. A record with another CID was
			// published again since: with other content, or with the same.
			if (atproto && !pinnedTile(pointer, tile)) return void stop(tileProblem('record-changed'));
			changed = Boolean(pointer.cid && tile.cid && tile.cid !== pointer.cid);
			const sizing = tile.manifest?.sizing;
			if (!viewport && opens !== 'fullscreen') {
				const inline = inlineLimits();
				collapsible = !needsFullscreen(sizing, inline);
				if (tilePresentation({ allowFullscreen, sizing, inline }) === 'fullscreen') enter();
			}
			await tick();
			// A tile that was just stopped is still being cleared away.
			await host.settled();
			if (mine !== attempt || !box) return;
			mount(tile, kit);
		} catch (error) {
			if (mine === attempt) stop(tileProblem((error as { code?: string })?.code));
		}
	}

	function mount(tile: Tile, kit: TileToolkit, again = false) {
		const mine = attempt;
		const place = box!;
		const sizing = tile.manifest?.sizing;
		const height = viewport
			? place.clientHeight
			: tileStartSize(sizing, place.clientWidth, limitsNow()).height;
		const events = new AbortController();
		const { signal } = events;
		const owner = host;
		// Close even if setup throws before all the guards are installed.
		const close = () => {
			updateContext = undefined;
			events.abort();
			owner.closing(tile.close());
		};
		end = close;
		// A hidden viewport still starting must release its frame and handshake deadline.
		let loaded = false;
		let connected = false;
		const ready = () => {
			if (!loaded || (viewport && !connected) || signal.aborted || mine !== attempt) return;
			if (owner !== host || startedWith !== binding()) return;
			loading = false;
			if (viewport && !notifiedReady) {
				notifiedReady = true;
				onready?.();
			}
		};
		tile.addEventListener(
			'load',
			() => {
				loaded = true;
				ready();
			},
			{ signal }
		);
		if (atproto) {
			// Check again after settling and on remount, before attaching private context.
			if (!pinnedTile(pointer, tile)) return void stop(tileProblem('record-changed'));
			updateContext = attachAtproto(
				tile,
				pointer.did,
				atproto,
				signal,
				confirmWrite,
				() => void stop(tileProblem('timeout')),
				({ dock }, kind) =>
					(kind === 'write' && !viewport) ||
					(!document.hidden &&
						navigator.userActivation?.isActive === true &&
						dock?.activated !== false),
				signInGate,
				() => {
					connected = true;
					ready();
				}
			);
		}
		const frame = tile.renderContent(height, {
			refuse: kit.refusable,
			...(owner.network && { credentialless: true, sandbox: 'allow-scripts allow-same-origin' })
		});
		if (owner.network) frame.referrerPolicy = 'no-referrer';
		tileName = manifestName(tile.manifest?.name);
		if (viewport) {
			frame.setAttribute('aria-label', tileName || 'Mini-app');
			frame.style.height = '100%';
			frame.style.width = '100%';
		} else frame.title = tileName || 'Mini-app';
		place.append(frame);

		let asked: number | undefined;
		let focusing: ReturnType<TileToolkit['guardFocus']> | undefined;
		const sizer = viewport
			? undefined
			: kit.tileSize(tile, frame, {
					limits: limitsNow(),
					column: shell,
					onRequest: (want) => {
						if (want.height) asked = want.height;
					}
				});
		// A link out of a tile is a request: refused unless the user has just acted in the
		// tile, and opened only from a prompt that shows the whole address.
		const links = host.network
			? undefined
			: kit.tileLinks(tile, {
					frame,
					open: kit.linkPrompt(prompts!, {
						label: 'This mini-app wants to open',
						dismiss: 'Cancel',
						maxShown: 8192
					})
				});
		// In a post the tile takes no input until it is picked, so that a wheel or a finger
		// crossing it scrolls the page; over the page there is nothing else to scroll.
		let picking: ReturnType<TileToolkit['engage']> | undefined;
		const pick = () => {
			if (viewport || modal) {
				picking?.stop();
				picking = undefined;
			} else
				picking ??= kit.engage(tile, frame, {
					start: 'engaged',
					label: `Use ${name}`,
					// Picked with a press: the keyboard goes in with it, by the guard's own way in, so
					// that one press is enough (engage itself only does so for Enter or Space).
					onChange: (on, why) => {
						if (on && why === 'picked') focusing?.focus();
					}
				});
		};
		pick();
		const engaged = () => picking?.engaged ?? true;
		// A tile can scroll the page it is in. Its moves are taken back, presses are kept off
		// what an unexplained move slid under the pointer, and one that keeps pulling the page
		// back to itself is stopped.
		const scrolling = host.scrollGuard
			? kit.guardScroll(tile, frame, { engaged, undo: host.scrollGuard === 'undo' })
			: undefined;
		const undeclare = scrolling && declareOwnScrolling(scrolling);
		// The keyboard only goes into the tile when the user takes it there.
		focusing = kit.guardFocus(
			tile,
			frame,
			viewport
				? { tabOrder: 'keep', pick: false }
				: {
						engaged,
						enterLabel: `Use the keyboard in ${name}`
					}
		);

		tile.addEventListener(
			'error',
			(event) => {
				const { error, reason, stage } = event as Partial<TileErrorEvent & TileLoadErrorEvent>;
				// Seen in Chromium when a tile starts just after others were closed: its worker is
				// refused once, and a second start goes through. So it is tried once more.
				if (!host.network && !again && (reason === 'worker' || reason === 'frame')) {
					end?.();
					end = undefined;
					relimit = undefined;
					loading = true;
					setTimeout(async () => {
						await host.settled();
						if (mine === attempt && box) mount(tile, kit, true);
					}, 1500);
					return;
				}
				stop(tileProblem(error ? error.code : reason, stage));
			},
			{ signal }
		);
		tile.addEventListener('stopped', (event) => stop(tileProblem((event as StoppedEvent).reason)), {
			signal
		});

		// The page's theme, for a tile that listens for data (tp-data): sent once it is ready,
		// and again when it changes. A tile that never listens is told nothing.
		let sent = false;
		const current = () =>
			request &&
			request === dataRequest &&
			!signal.aborted &&
			mine === attempt &&
			owner === host &&
			startedWith === binding();
		const failRequest = () => {
			if (current()) void stop(tileProblem(undefined));
		};
		let listening = false;
		let told = '';
		retheme = () => {
			const now = themeNow();
			const said = JSON.stringify(now ?? null);
			if (!now || !listening || said === told) return;
			told = said;
			try {
				tile.sendProtocol('data', 'payload', { theme: now });
			} catch {
				// Not rendered any more: it is being stopped.
			}
		};
		tile.addEventListener(
			'protocol',
			(event) => {
				const { protocol, kind, payload } = event as ProtocolEvent;
				if (protocol !== 'data') return;
				if (kind === 'payload' && sent && request && current()) {
					try {
						void Promise.resolve(request.onPayload(payload)).catch(failRequest);
					} catch {
						failRequest();
					}
				}
				if (kind !== 'ready') return;
				listening = true;
				// Every `listen()` is answered, also one after the tile reloaded itself.
				told = '';
				retheme?.();
				if (!request || requested || !current()) return;
				requested = true;
				try {
					tile.sendProtocol('data', 'payload', request.payload);
					sent = true;
				} catch {
					failRequest();
				}
			},
			{ signal }
		);
		const unwatch = watchTileTheme(() => retheme?.());
		retheme();

		const cleanup = () => {
			unwatch();
			retheme = undefined;
			links?.stop();
			picking?.stop();
			focusing?.stop();
			undeclare?.();
			scrolling?.stop();
			close();
		};
		// Viewport pages scroll inside their frame. No card resizing or offscreen timer.
		if (!sizer) {
			end = cleanup;
			return;
		}

		let limited = '';
		relimit = (restore = false) => {
			pick();
			const limits = limitsNow();
			const same = limited === (limited = JSON.stringify(limits));
			if (same && !restore) return;
			sizer.setLimits(limits);
			// Back in place, a tile that asked for nothing returns to the size it started at.
			if (restore)
				sizer.request({
					height: asked ?? tileStartSize(sizing, place.clientWidth, inlineLimits()).height
				});
		};
		const resized = new ResizeObserver(() => relimit?.());
		resized.observe(place);
		window.addEventListener('resize', () => relimit?.(), { signal });

		// A tile nobody is looking at is stopped: scrolled away, hidden with its page, or in a
		// tab that is not shown.
		let away: ReturnType<typeof setTimeout> | undefined;
		let visible = true;
		const watch = () => {
			const shown = visible && document.visibilityState === 'visible';
			host.seen(key, shown);
			clearTimeout(away);
			away = shown
				? undefined
				: setTimeout(
						() => stop(undefined, { refocus: false }),
						// In a tab that is not shown, Chromium pauses a tile's media (the frame refuses
						// `media-playback-while-not-visible`). Firefox and Safari do not: there a
						// hidden tile is stopped as soon as one scrolled away is.
						visible && support.contained ? host.closeAfterHidden : host.closeAfter
					);
		};
		const seen = new IntersectionObserver((entries) => {
			visible = entries[entries.length - 1].isIntersecting;
			watch();
		});
		seen.observe(shell!);
		document.addEventListener('visibilitychange', watch, { signal });

		end = () => {
			clearTimeout(away);
			seen.disconnect();
			resized.disconnect();
			sizer.stop();
			cleanup();
		};
	}

	/**
	 * Stops the tile. Resolves once the history is back where it was before the tile started,
	 * whatever the tile added to it. `unwind: false` leaves the history alone, for a
	 * navigation that is under way.
	 */
	function stop(message?: string, { refocus = true, unwind = true } = {}): Promise<void> {
		const running = phase === 'running';
		request = undefined;
		unwatchViewport?.();
		unwatchViewport = undefined;
		attempt++;
		// The frame goes first: only then are its history entries dead and safe to step over.
		end?.();
		end = undefined;
		relimit = undefined;
		(runningHost ?? host).end(key);
		runningHost = undefined;
		leave();
		entry = undefined;
		phase = 'idle';
		loading = false;
		problem = message;
		const settled = tracked ? past.end({ keep: !unwind }) : Promise.resolve();
		tracked = false;
		if (!running) return settled;
		if (message) onerror?.(message);
		onstop?.();
		if (refocus) void tick().then(() => playButton?.focus({ preventScroll: true }));
		return settled;
	}

	// Over the page: the same element, shown as a modal dialog. It is not moved, since moving
	// a frame reloads it; a modal dialog makes the page behind it inert and keeps Tab inside.
	function enter() {
		if (!shell || modal) return;
		shell.removeAttribute('open');
		shell.showModal();
		modal = true;
		mode = 'fullscreen';
		stopButton?.focus({ preventScroll: true });
		overflow = document.documentElement.style.overflow;
		document.documentElement.style.overflow = 'hidden';
		// One history entry, so that the browser's back button closes it. Kept on top of
		// whatever the tile adds, so that Back reaches the page and not only the tile.
		entry = past.push();
		clearInterval(topping);
		topping = setInterval(() => (entry = past.retop(entry)), 250);
	}
	function leave() {
		if (!modal) return;
		clearInterval(topping);
		modal = false;
		mode = 'inline';
		if (shell?.isConnected) {
			shell.close();
			// A compact card's frame is never in place: it goes, hidden, with the tile.
			if (!compact) shell.setAttribute('open', '');
		}
		document.documentElement.style.overflow = overflow ?? '';
	}
	function expand() {
		enter();
		// Over the page it sits on another background.
		void tick().then(() => retheme?.());
		void tick().then(() => relimit?.());
	}
	function collapse() {
		leave();
		// The entry goes at once where the tile added nothing after it; else when the tile stops.
		void past.drop(entry);
		entry = undefined;
		stopButton?.focus({ preventScroll: true });
		void tick().then(() => {
			relimit?.(true);
			retheme?.();
		});
	}
	// The author's link in the bar of a tile over the page: the tile is stopped and the history
	// put back first, then the link is followed, from the card.
	async function visit(event: MouseEvent) {
		if (!modal || event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
		event.preventDefault();
		await stop(undefined, { refocus: false });
		await tick();
		root?.querySelector<HTMLAnchorElement>('a[data-tile-author]')?.click();
	}
	// Back, from the entry of a tile over the page.
	function onpopstate() {
		if (modal && entry && past.current() !== entry) void stop();
	}

	// The app's verdict can change under a running tile (its author was just blocked).
	$effect(() => {
		if (!playable || (viewport && covered)) untrack(() => phase !== 'idle' && void stop(reason));
	});

	// Removed while running. Where a navigation has already moved the page on, the history is
	// left as it is; where the player just went (its post was filtered, a list was rebuilt),
	// its entries are taken back.
	onDestroy(() => void stop(undefined, { refocus: false }));
</script>

<svelte:window {onpopstate} />

{#if confirmation}
	<TileConfirmation {...confirmation} />
{/if}

{#snippet credit(lead: string, named = '')}
	<span class="flex min-w-12 items-center gap-1.5">
		<Icon img={Blocks} size={14} class="shrink-0" />
		{#if named}<span
				data-tile-name
				class="min-w-0 shrink-[9] truncate font-medium text-base-950 dark:text-base-50"
				>{named}</span
			><span aria-hidden="true">·</span>{/if}
		<span class="min-w-0 truncate"
			>{lead}
			{#if profile}<a
					href={profile}
					data-tile-author
					class={cn('font-medium', action, focus)}
					onclickcapture={visit}>{byline}</a
				>{:else}<span class="font-medium">{byline}</span>{/if}</span
		>
	</span>
{/snippet}

<!-- The border and the bar are the app's: what is inside them is the mini-app. -->
{#snippet stage()}
	<!-- In place it is an open dialog. Set once: a modal dialog that loses its `open` attribute
	     no longer closes with Escape, so it is not left to a template that sets it again. -->
	<dialog
		bind:this={shell}
		{@attach (dialog) => void untrack(() => !compact && dialog.setAttribute('open', ''))}
		onclose={() => modal && stop()}
		aria-label={tileName ? `${tileName}, a mini-app by ${byline}` : `Mini-app by ${byline}`}
		oncancel={(event) => {
			event.preventDefault();
			stop();
		}}
		class={cn(
			'm-0 max-h-none max-w-none p-0 text-base-950 dark:text-base-50',
			compact && 'not-open:hidden',
			mode === 'fullscreen'
				? 'fixed inset-0 flex h-dvh w-dvw flex-col overflow-hidden border-0 bg-base-50 pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] dark:bg-base-950'
				: cn('static block w-full overflow-visible rounded-ui border-2 bg-transparent', line)
		)}
	>
		<header
			bind:this={bar}
			class={cn(
				'flex shrink-0 items-center gap-2 border-b pl-3 text-xs',
				// In place the bar follows the page down: it is on screen while any of the tile is.
				mode === 'fullscreen'
					? 'py-1.5 pr-1.5 text-sm'
					: 'sticky z-2 rounded-t-[inherit] py-0.5 pr-0.5',
				line,
				recess,
				muted
			)}
			style:top={mode === 'inline' ? (typeof top === 'number' ? `${top}px` : top) : undefined}
		>
			<span class="flex min-w-0 flex-1 items-center gap-2">
				{@render credit('Mini-app by', tileName)}
				{#if changed}<span class="min-w-0 shrink-[99] truncate">· republished since posted</span
					>{/if}
			</span>
			{#if mode === 'fullscreen'}
				{#if collapsible}
					<IconButton label="Show in post" size="sm" onclick={collapse}
						><Icon img={Minimize2} size={15} /></IconButton
					>
				{/if}
			{:else if allowFullscreen && !loading}
				<IconButton label="Full screen" size="sm" onclick={expand}
					><Icon img={Maximize2} size={15} /></IconButton
				>
			{/if}
			<IconButton bind:ref={stopButton} label="Stop mini-app" size="sm" onclick={() => stop()}
				><Icon img={X} size={16} /></IconButton
			>
		</header>
		<div
			bind:this={box}
			class={cn(
				'relative min-h-0 overflow-hidden bg-base-50 dark:bg-base-950',
				mode === 'fullscreen' ? 'flex-1' : 'rounded-b-[inherit]'
			)}
			style:min-height={loading && mode === 'inline' ? `${reserved}px` : undefined}
		>
			{#if loading}
				<p
					role="status"
					class={cn(
						'pointer-events-none absolute inset-0 z-1 flex items-center justify-center text-sm',
						recess,
						muted
					)}
				>
					Loading…
				</p>
			{/if}
		</div>
		{#if mode === 'fullscreen'}
			<!-- Tab out of the tile's last field lands on the bar, not outside the page. Never
			     holds the focus itself: it hands it to the stop button at once. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<span tabindex="0" data-tile-return onfocus={() => stopButton?.focus()}></span>
		{/if}
		<div
			bind:this={prompts}
			class="tile-prompts [--tile-accent:var(--accent-700)] [--tile-bg:var(--base-50)] [--tile-fg:var(--base-950)] [--tile-line:var(--base-300)] dark:[--tile-accent:var(--accent-300)] dark:[--tile-bg:var(--base-925)] dark:[--tile-fg:var(--base-50)] dark:[--tile-line:var(--base-800)]"
		></div>
	</dialog>
{/snippet}

<div
	bind:this={root}
	data-tile={pointer.uri}
	class={cn('min-w-0 font-sans', compact && 'max-w-md', className)}
>
	{#if viewport}
		{#if phase === 'running'}
			<div bind:this={box} class="tile-viewport"></div>
		{:else if problem}
			<p role="alert">{problem}</p>
		{/if}
	{:else if compact}
		<!-- One row that stays where it is: the tile opens over the page, so nothing around the
		     card moves, in a chat or anywhere else. -->
		<div
			class={cn('flex items-center overflow-hidden rounded-ui border', line)}
			style:height="{TILE_COMPACT_HEIGHT}px"
		>
			{#if covered}
				<span class={cn('ml-2 grid size-10 shrink-0 place-items-center rounded-md', recess, muted)}>
					<Icon img={EyeOff} size={16} />
				</span>
				<span class={cn('min-w-0 flex-1 truncate px-3 text-sm', muted)}
					>{!playable && reason && reason !== warning ? `${warning} · ${reason}` : warning}</span
				>
				{#if playable}
					<button
						type="button"
						class={cn('mr-3 cursor-pointer text-sm font-medium', action, focus)}
						onclick={reveal}>Show</button
					>
				{/if}
			{:else}
				<button
					bind:this={playButton}
					type="button"
					disabled={!playable}
					aria-label="Play mini-app by {byline}"
					aria-describedby="{uid}-heading {uid}-line"
					onclick={play}
					class={cn(
						'group flex size-full min-w-0 cursor-pointer items-center gap-3 pr-3 pl-2 text-left disabled:cursor-default',
						playable && hoverRecess,
						focus,
						'focus-visible:-outline-offset-2'
					)}
				>
					<span
						class={cn(
							'relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-md',
							recess,
							muted
						)}
					>
						{#if picture}
							<img
								src={picture}
								alt=""
								decoding="async"
								loading="lazy"
								referrerpolicy="no-referrer"
								class="absolute inset-0 size-full object-cover"
								onerror={() => (failed = image)}
							/>
						{:else}
							<Icon img={Blocks} size={18} />
						{/if}
					</span>
					<span class="flex min-w-0 flex-1 flex-col">
						<span
							id="{uid}-heading"
							class="truncate text-sm leading-snug font-semibold text-base-950 dark:text-base-50"
							>{heading}</span
						>
						<span id="{uid}-line" class={cn('truncate text-xs leading-snug', muted)}
							>{problem ?? (!playable && reason ? reason : `Mini-app by ${byline}`)}</span
						>
					</span>
					{#if playable}
						<span
							class="grid size-7 shrink-0 place-items-center rounded-full bg-accent-400 text-base-950 transition-transform duration-(--atmo-duration) group-hover:scale-105 motion-reduce:transition-none"
							><Icon img={Play} size={13} class="translate-x-px" /></span
						>
					{/if}
				</button>
			{/if}
		</div>
		{#if problem}<span role="alert" class="sr-only">{problem}</span>{/if}
		<!-- The bar's author link, followed from here once the tile has stopped (`visit`). The
		     card itself is one button, with no room for a link of its own. -->
		{#if profile}<a href={profile} data-tile-author hidden tabindex="-1">{byline}</a>{/if}
		{#if phase === 'running'}
			{@render stage()}
		{/if}
	{:else if phase === 'running'}
		{@render stage()}
	{:else}
		<div class={cn('overflow-hidden rounded-ui border', line)}>
			{#if covered}
				<div class="flex items-center justify-between gap-3 border-b px-4 py-2.5 {line}">
					<span class={cn('text-sm', muted)}>{warning}</span>
					{#if playable}
						<button
							type="button"
							class={cn('cursor-pointer text-sm font-medium', action, focus)}
							onclick={reveal}>Show</button
						>
					{/if}
				</div>
			{:else}
				<button
					bind:this={playButton}
					type="button"
					disabled={!playable}
					aria-label="Play mini-app by {byline}"
					aria-describedby="{uid}-heading"
					onclick={play}
					class={cn(
						'group relative block w-full cursor-pointer overflow-hidden disabled:cursor-default',
						picture ? 'aspect-[1.91/1] bg-black' : cn('h-24', recess),
						focus,
						'focus-visible:-outline-offset-2'
					)}
				>
					{#if picture}
						<img
							src={picture}
							alt=""
							decoding="async"
							referrerpolicy="no-referrer"
							class="absolute inset-0 size-full object-cover"
							onerror={() => (failed = image)}
						/>
					{/if}
					{#if playable}
						<span
							class="absolute top-1/2 left-1/2 flex size-12 -translate-1/2 items-center justify-center rounded-full bg-accent-400 text-base-950 transition-transform duration-(--atmo-duration) group-hover:scale-105 motion-reduce:transition-none"
							><Icon img={Play} size={20} class="translate-x-px" /></span
						>
					{/if}
				</button>
			{/if}
			<div class="flex flex-col gap-1 px-4 py-3">
				<span
					id="{uid}-heading"
					class="line-clamp-2 text-[15px] leading-snug font-semibold wrap-anywhere">{heading}</span
				>
				{#if description}<span class={cn('line-clamp-2 text-sm leading-snug', muted)}
						>{description}</span
					>{/if}
				<span class={cn('mt-1.5 border-t pt-2 text-xs', line, muted)}
					>{@render credit('Runs a mini-app by')}</span
				>
				{#if problem || (!playable && reason)}
					<span role={problem ? 'alert' : undefined} class={cn('text-sm', muted)}
						>{problem ?? reason}</span
					>
				{/if}
			</div>
		</div>
	{/if}
</div>

<style>
	.tile-viewport {
		position: fixed;
		inset: 0;
		height: 100vh;
		height: 100dvh;
		overflow: hidden;
	}

	/* The loader's own link prompt, in the app's look. Its inline styles need overriding. */
	.tile-prompts :global(.tile-link-dialog) {
		/* Centred, as a dialog is before a CSS reset takes its margin; the loader moves it clear of the tile. */
		margin: auto;
		padding: 1.25rem;
		border: 1px solid var(--tile-line) !important;
		border-radius: 14px !important;
		background: var(--tile-bg);
		color: var(--tile-fg);
		font-size: 0.875rem;
	}
	.tile-prompts :global(.tile-link-dialog::backdrop) {
		background: rgb(0 0 0 / 0.55);
	}
	.tile-prompts :global(.tile-link-host) {
		font-size: 1.125rem !important;
		font-weight: 600 !important;
	}
	.tile-prompts :global(.tile-link-dismiss),
	.tile-prompts :global(.tile-link-open) {
		border: 1px solid var(--tile-line) !important;
		border-radius: 10px !important;
		background: transparent;
		color: inherit;
		font-size: 0.8125rem !important;
		font-weight: 500;
		cursor: pointer;
	}
	.tile-prompts :global(.tile-link-open) {
		border-color: var(--tile-accent) !important;
		color: var(--tile-accent);
	}
	.tile-prompts :global(.tile-link-open[aria-disabled='true']) {
		cursor: default;
	}
</style>
