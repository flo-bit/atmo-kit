<script lang="ts">
	import { tick, untrack } from 'svelte';
	import {
		ArrowLeft,
		ArrowRight,
		ChevronLeft,
		ChevronRight,
		Ellipsis,
		FilePlus,
		Plus,
		Redo2,
		Trash2,
		Undo2
	} from '@sketchyicons/svelte';
	import Icon from '../components/Icon.svelte';
	import IconButton from '../components/IconButton.svelte';
	import Menu from '../components/Menu.svelte';
	import MenuItem from '../components/MenuItem.svelte';
	import MenuSeparator from '../components/MenuSeparator.svelte';
	import StickerPage, { type StickerPageController } from './StickerPage.svelte';
	import StickerPocket from './StickerPocket.svelte';
	import {
		STICKER_BOOK_LIMITS as LIMITS,
		addPage,
		canRemovePage,
		fitPlacement,
		movePage,
		movePlacement,
		placeSticker,
		removePage,
		removePlacement,
		sameStickerBook,
		sameStickerRef,
		stackPlacement,
		stickerBookFavorites,
		stickerBookHasRoom,
		stickerBookPocket,
		stickerBookSize,
		stickerBookSpots,
		titlePage,
		toggleFavorite,
		updatePlacement,
		type StickerBookItem,
		type StickerBookRef,
		type StickerBookSpot,
		type StickerBookValue
	} from './book.js';
	import { paperTone } from './paper.js';
	import { STICKER_REST_LIGHT } from './surface.js';
	import { driveSticker } from './laminate.js';
	import { BOOK_TILT, followOrientation, tiltTransform, unprojectTilt } from './tilt.js';

	let {
		book,
		stickers,
		editable = false,
		onchange,
		oninspect,
		page = $bindable(0),
		orientation = false,
		class: className
	}: {
		/** The `pages` and `favorites` of the record. Any other fields are passed back unchanged. */
		book: StickerBookValue;
		/** Every verified copy the account holds, placed or not. The pocket is worked out from them. */
		stickers: readonly StickerBookItem[];
		/** The owner arranges the book. Viewers get a still book. */
		editable?: boolean;
		/** A committed edit: a drop, a button, a finished title. Never while a gesture is under way. */
		onchange?: (book: StickerBookValue) => void;
		/** A sticker was chosen to look at. */
		oninspect?: (sticker: StickerBookItem) => void;
		/** Index of the page that is open. In a spread, either of its two pages. */
		page?: number;
		/**
		 * Lean and light the book by how the device is held, where the page is secure and the
		 * browser reports it. Nothing is asked for: see `requestStickerOrientation`.
		 */
		orientation?: boolean;
		class?: string;
	} = $props();

	type Selection = { page: number; index: number };
	type Step = { book: StickerBookValue; page: number };

	// The book as edited here. A new `book` from the host replaces it.
	let current = $state.raw(untrack(() => book));
	let undos = $state.raw<Step[]>([]);
	let redos = $state.raw<Step[]>([]);
	let selection = $state.raw<Selection>();
	let merging = '',
		mergedAt = 0;
	// Everything a hand has under way: a carried sticker, a handle, a page being dragged.
	// Each entry gives its gesture up without committing anything.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const live = new Set<() => void>();
	/** Drops every gesture and turn in progress. Nothing is committed and no page is added. */
	function letGo() {
		for (const cancel of [...live]) cancel();
		live.clear();
		finish(false);
	}
	$effect.pre(() => {
		const incoming = book;
		untrack(() => {
			if (incoming === current) return;
			// The host's own copy of what we sent keeps the history. Anything else starts over,
			// and a gesture that began on the old book must not end on the new one: its page and
			// placement numbers may mean other stickers there.
			if (!sameStickerBook(incoming, current)) {
				letGo();
				undos = [];
				redos = [];
				selection = undefined;
			}
			current = incoming;
		});
	});
	// Gone from the page: no listener, frame or timer stays behind, and nothing is written.
	$effect(() => () => untrack(letGo));

	const pages = $derived(Array.isArray(current?.pages) ? current.pages : []);
	const pocket = $derived(stickerBookPocket(current, stickers));
	const open = $derived(
		Math.min(Math.max(0, Math.round(page) || 0), Math.max(0, pages.length - 1))
	);

	let root = $state<HTMLElement>();
	let stage = $state<HTMLElement>();
	let pocketElement = $state<HTMLElement>();
	let spread = $state(false);
	$effect(() => {
		if (!root) return;
		const measure = () => (spread = root!.clientWidth >= 600);
		const resize = new ResizeObserver(measure);
		resize.observe(root);
		measure();
		return () => resize.disconnect();
	});
	const first = $derived(spread ? open - (open % 2) : open);
	const visible = $derived(
		(spread ? [first, first + 1] : [first]).filter((index) => index < pages.length)
	);

	// The open book is one object. It leans a little toward the pointer, and the same lean is
	// the light on the paper and on every finish. Pressed, turned or edited, it holds still.
	let light = $state.raw<{ x: number; y: number }>(STICKER_REST_LIGHT);
	let lean = $state<HTMLElement>();
	let block = $state<HTMLElement>();
	let ground = $state<HTMLElement>();
	const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	/** Where the book is asked to lean, both axes -1 to 1, and whether that moves the light. */
	const flatAim = { x: 0, y: 0, lx: 0, ly: 0, lit: false, by: '' };
	let aim = { ...flatAim },
		pose = { x: 0, y: 0 },
		leaning = 0,
		leanedAt = 0,
		finger: number | undefined,
		lighting: ReturnType<typeof setTimeout> | undefined,
		shaded = '0 0',
		touching: AbortController | undefined;
	// Pointers that are down on the book. A turn, a carried sticker or a title being typed
	// hold it too, as it is, so nothing moves under a hand that is doing something.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const pressing = new Set<number>();
	const typing = () => {
		const active = document.activeElement;
		return !!active && !!root?.contains(active) && active.matches('input, textarea');
	};
	const steady = () => pressing.size > 0 || !!turn || handling || !!held || typing();
	function settleLean() {
		// A hand at work keeps the light it has: nothing is painted again under it.
		const next =
			still() || !aim.lit
				? STICKER_REST_LIGHT
				: steady()
					? light
					: {
							x: Math.round(aim.lx * 0.7 * 25) / 25 || 0,
							y: Math.round(aim.ly * 0.7 * 25) / 25 || 0
						};
		if (next.x !== light.x || next.y !== light.y) light = next;
		if (!leaning) {
			leanedAt = 0;
			leaning = requestAnimationFrame(leanStep);
		}
	}
	function leanStep(now: number) {
		leaning = 0;
		const held = !still() && steady(),
			tx = still() ? 0 : held ? pose.x : aim.x,
			ty = still() ? 0 : held ? pose.y : aim.y;
		// Toward the pointer quickly, back to rest gently. Frames stop once it has arrived.
		const dt = leanedAt ? Math.min(64, now - leanedAt) : 16,
			k = still() ? 1 : 1 - Math.exp(-dt / (tx || ty ? 130 : 240));
		leanedAt = now;
		pose.x += (tx - pose.x) * k;
		pose.y += (ty - pose.y) * k;
		if (Math.abs(tx - pose.x) < 0.004 && Math.abs(ty - pose.y) < 0.004) pose = { x: tx, y: ty };
		const turned = tiltTransform(pose.x, pose.y);
		if (block) {
			block.style.transform = turned && `perspective(${BOOK_TILT.perspective}px) ${turned}`;
			block.style.willChange = turned && 'transform';
		}
		// The shadow stays on the table and slips out on the side that lifts.
		if (ground)
			ground.style.transform =
				turned && `translate(${(-pose.x * 6).toFixed(2)}px,${(-pose.y * 4).toFixed(2)}px)`;
		// The paper is lit by the same lean, a little differently on either side of the fold.
		const lit = `${Math.round(pose.x * 25) / 25 || 0} ${Math.round(pose.y * 25) / 25 || 0}`;
		if (lean && lit !== shaded) {
			shaded = lit;
			for (const [index, name] of (['--book-lean-x', '--book-lean-y'] as const).entries()) {
				const value = lit.split(' ')[index];
				if (value === '0') lean.style.removeProperty(name);
				else lean.style.setProperty(name, value);
			}
		}
		if (pose.x !== tx || pose.y !== ty) leaning = requestAnimationFrame(leanStep);
	}
	function towards(event: PointerEvent, lit: boolean) {
		const rect = root?.getBoundingClientRect(),
			book = lean?.getBoundingClientRect();
		if (!rect?.width || !rect.height || !book?.width || !book.height) return;
		const side = (value: number) => Math.max(-1, Math.min(1, value));
		// The book leans under a pointer that is over it, and lies down as the pointer leaves
		// for the pocket. The light follows over all of it.
		const away = Math.hypot(
			Math.max(book.left - event.clientX, 0, event.clientX - book.right),
			Math.max(book.top - event.clientY, 0, event.clientY - book.bottom)
		);
		const near = Math.max(0, 1 - away / 40);
		aim = {
			x: side((2 * (event.clientX - book.left)) / book.width - 1) * near,
			y: side((2 * (event.clientY - book.top)) / book.height - 1) * near,
			lx: side((2 * (event.clientX - rect.left)) / rect.width - 1),
			ly: side((2 * (event.clientY - rect.top)) / rect.height - 1),
			lit,
			by: event.pointerType
		};
		settleLean();
	}
	function rest(by?: string) {
		if (by && aim.by !== by) return;
		aim = { ...flatAim };
		settleLean();
	}
	// Focus can move while the pages are being drawn. Look once that is over.
	const refocus = () => void tick().then(settleLean);
	function track(event: PointerEvent) {
		if (event.pointerType !== 'mouse' || still()) return;
		// A release that never arrived, for example behind a context menu, must not hold the
		// book for good.
		if (!event.buttons && pressing.size) pressing.clear();
		towards(event, true);
	}
	$effect(() => {
		if (!root) return;
		const node = root,
			off = new AbortController(),
			options = { signal: off.signal, capture: true };
		node.addEventListener(
			'pointerdown',
			(event) => {
				// A finger on the paper tips the book toward it, as a press would. That is a
				// transform and nothing else: the touch still scrolls, turns and pinches as before.
				const target = event.target as Element;
				if (
					event.pointerType === 'touch' &&
					event.isPrimary &&
					aim.by !== 'device' &&
					!pressing.size &&
					// With a sticker selected, a second finger may follow to turn and size it.
					!selection &&
					stage?.contains(target) &&
					!target.closest(
						'input, [data-book-bar], [data-sticker-frame], button:not([data-sticker-spot], [data-book-edge]), a:not([data-sticker-spot])'
					) &&
					!(editable && target.closest('[data-sticker-spot]'))
				) {
					finger = event.pointerId;
					if (still()) return;
					towards(event, false);
					// The finishes catch the light only for a finger that rests: a scroll or a swipe
					// that begins here never has them painted again.
					const { clientX, clientY } = event;
					clearTimeout(lighting);
					lighting = setTimeout(() => {
						if (finger !== event.pointerId || aim.by !== 'touch' || steady()) return;
						aim.lit = true;
						settleLean();
					}, 180);
					node.addEventListener(
						'pointermove',
						(next) => {
							if (
								next.pointerId === event.pointerId &&
								Math.hypot(next.clientX - clientX, next.clientY - clientY) > 6
							)
								clearTimeout(lighting);
						},
						{ signal: (touching = new AbortController()).signal, capture: true }
					);
					return;
				}
				// Only a press that is sure to be released: a context menu swallows its own.
				if (event.button) return;
				pressing.add(event.pointerId);
				settleLean();
			},
			options
		);
		const up = (event: PointerEvent) => {
			const held = pressing.delete(event.pointerId);
			if (finger === event.pointerId) {
				finger = undefined;
				clearTimeout(lighting);
				touching?.abort();
				rest('touch');
			} else if (held) settleLean();
		};
		window.addEventListener('pointerup', up, options);
		window.addEventListener('pointercancel', up, options);
		window.addEventListener(
			'blur',
			() => {
				pressing.clear();
				finger = undefined;
				rest();
			},
			{ signal: off.signal }
		);
		matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', settleLean, options);
		return () => {
			off.abort();
			cancelAnimationFrame(leaning);
			clearTimeout(lighting);
			touching?.abort();
			leaning = 0;
			pressing.clear();
		};
	});
	$effect(() => {
		if (!orientation) return;
		const stop = followOrientation((x, y) => {
			aim = { x, y, lx: x, ly: y, lit: true, by: 'device' };
			settleLean();
		});
		return () => {
			stop();
			untrack(() => rest('device'));
		};
	});
	// Everything on the pages is placed in the flat book's own pixels. These read an element
	// and a pointer as they would be with the book lying flat, whatever its lean just now.
	function flatly<T>(read: () => T): T {
		const turned = block?.style.transform;
		if (!block || !turned) return read();
		block.style.transform = 'none';
		try {
			return read();
		} finally {
			block.style.transform = turned;
		}
	}
	function flat(x: number, y: number) {
		const rect = pose.x || pose.y ? lean?.getBoundingClientRect() : undefined;
		if (!rect?.width) return { x, y };
		return unprojectTilt(
			{ x, y },
			{ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
			pose.x,
			pose.y
		);
	}

	let message = $state('');
	function say(text: string) {
		message = message === text ? `${text}\u00a0` : text;
	}

	function commit(next: StickerBookValue, merge = '') {
		if (!editable || next === current) return false;
		const now = Date.now();
		// A run of nudges on one sticker is one step back.
		if (!(merge && merge === merging && now - mergedAt < 900 && undos.length))
			undos = [...undos.slice(-99), { book: current, page: open }];
		merging = merge;
		mergedAt = now;
		redos = [];
		current = next;
		onchange?.(next);
		return true;
	}
	function restored(then: StickerBookValue): StickerBookValue {
		const now = current as Record<string, unknown>,
			was = then as Record<string, unknown>;
		const rest = (value: Record<string, unknown>) =>
			Object.keys(value).filter((name) => name !== 'pages' && name !== 'favorites');
		// Nothing else has changed: the earlier value itself.
		if (
			rest(now).length === rest(was).length &&
			rest(now).every((name) => name in was && Object.is(now[name], was[name]))
		)
			return then;
		const next: Record<string, unknown> = { ...now, pages: was.pages };
		if ('favorites' in was) next.favorites = was.favorites;
		else delete next.favorites;
		return next as StickerBookValue;
	}
	function travel(from: Step[], to: Step[]): [Step[], Step[]] | undefined {
		const step = from.at(-1);
		if (!step || !editable) return;
		const here = { book: current, page: open };
		merging = '';
		selection = undefined;
		// Only the pages and favorites go back. Whatever else the host has put on the book
		// since, such as a new `updatedAt` or `cid`, stays as it is now.
		const next = restored(step.book);
		current = next;
		page = step.page;
		onchange?.(next);
		return [from.slice(0, -1), [...to, here]] satisfies [Step[], Step[]];
	}
	function undo() {
		const moved = travel(undos, redos);
		if (!moved) return;
		[undos, redos] = moved;
		say('Undone');
	}
	function redo() {
		const moved = travel(redos, undos);
		if (!moved) return;
		[redos, undos] = moved;
		say('Redone');
	}

	// Page turns. The pages before and after the open ones are kept ready, hidden, so a turn
	// never waits for them and their images are loaded ahead. Nothing further away is fetched.
	const step = $derived(spread ? 2 : 1);
	const extra = $derived(
		(pages.length === 0 && editable) || (spread && pages.length % 2 === 1) ? 1 : 0
	);
	const last = $derived(
		Math.max(0, spread ? pages.length - 1 - ((pages.length - 1) % 2) : pages.length - 1)
	);
	// Turning on from the end of the owner's book adds two pages, unless the open ones are
	// still empty: a stray swipe does not pile up blank paper.
	const growth = $derived(
		editable &&
			pages.length > 0 &&
			first >= last &&
			visible.some((index) => pages[index].placements?.length || pages[index].title)
			? // Two more, and in a spread one extra if its right side is still missing.
				Math.min(2 + (spread ? pages.length % 2 : 0), LIMITS.pages - pages.length)
			: 0
	);
	const added = (count: number) => (count === 1 ? 'A page added' : `${count} pages added`);
	let turn = $state.raw<{ from: number; to: number; add: number }>();
	const shown = $derived.by(() => {
		const count = pages.length + Math.max(extra, turn?.add ?? 0),
			list: number[] = [];
		for (let index = Math.max(0, first - step); index < Math.min(count, first + 2 * step); index++)
			list.push(index);
		if (turn)
			for (let index = turn.to; index < Math.min(count, turn.to + step); index++)
				if (!list.includes(index)) list.push(index);
		return list.sort((a, b) => a - b);
	});
	// Neighbouring pages first load their pictures only. Their materials are drawn a moment
	// after the open pages have settled, never during startup or a turn.
	let warm = $state.raw<number[]>([]);
	$effect(() => {
		const list = shown;
		if (turn) return;
		const timer = setTimeout(() => (warm = list), 450);
		return () => clearTimeout(timer);
	});
	// The sheet that turns: `front` is the side being folded away (or, turning back on a
	// single page, laid down again), `back` the page on its other side, if there is one.
	const sheetOf = (moving: { from: number; to: number }) => {
		const forward = moving.to > moving.from;
		return spread
			? forward
				? { front: moving.from + 1, back: moving.to, under: moving.to + 1, side: 'right' }
				: { front: moving.from, back: moving.to + 1, under: moving.to, side: 'left' }
			: forward
				? { front: moving.from, back: -1, under: moving.to, side: 'only' }
				: { front: moving.to, back: -1, under: moving.from, side: 'only' };
	};
	function role(index: number) {
		if (!turn)
			return spread
				? index === first
					? 'left'
					: index === first + 1
						? 'right'
						: ''
				: index === first
					? 'only'
					: '';
		const { front, back, under, side } = sheetOf(turn);
		if (index === front) return `${side} turn front${!spread && turn.to < turn.from ? ' lay' : ''}`;
		if (index === back) return `${side} turn back`;
		if (index === under) return `${side} reveal`;
		// The page of the open spread that stays where it is.
		if (spread && (index === turn.from || index === turn.from + 1))
			return index % 2 ? 'right' : 'left';
		return '';
	}
	$effect(() => {
		// A turn or a sticker in the hand holds the book as it is, and lets it lean again after.
		void turn;
		void held;
		untrack(settleLean);
	});

	// The turning sheet is folded flat along a line that sweeps from its free edge to the
	// binding, as a page that is curled over does. Everything is a transform or a clip of what
	// is already drawn: no page is painted again while it turns.
	type Dot = [number, number];
	type Curl = {
		front: HTMLElement;
		back: HTMLElement;
		sheen: HTMLElement | null;
		under: HTMLElement | null;
		clip: HTMLElement | null;
		cast: HTMLElement | null;
		/** Width and height of one page, and where the sheet starts in the stage. */
		w: number;
		h: number;
		left: number;
		/** The bound edge is on the right, as for the left page of a spread. */
		mirrored: boolean;
		/** Laid down rather than lifted: a single page coming back. */
		reversed: boolean;
		single: boolean;
		/** The pictures stuck on either side of the sheet, lit by its turn. */
		lit: { image: Element; back: boolean }[];
		/** The light they were last painted for, and what that cost. */
		shone: string;
		rest: number;
	};
	let curl: Curl | undefined,
		grip = { y: 0.82, lean: 0 };
	// Keep the part of a polygon where a*x + b*y + c is not negative.
	function keep(shape: Dot[], a: number, b: number, c: number) {
		const out: Dot[] = [];
		shape.forEach((p, i) => {
			const q = shape[(i + 1) % shape.length];
			const dp = a * p[0] + b * p[1] + c,
				dq = a * q[0] + b * q[1] + c;
			if (dp >= 0) out.push(p);
			if (dp >= 0 !== dq >= 0) {
				const t = dp / (dp - dq);
				out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
			}
		});
		return out;
	}
	const outline = (shape: Dot[]) =>
		shape.length > 2
			? `polygon(${shape.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`
			: 'polygon(0 0)';
	function measure() {
		if (!turn || !stage) return;
		const { front, back } = sheetOf(turn);
		const find = (index: number) =>
			stage!.querySelector<HTMLElement>(`:scope > [data-book-page="${index}"]`);
		const frontLeaf = find(front),
			backLeaf = back < 0 ? stage.querySelector<HTMLElement>(':scope > .flap') : find(back);
		// The pages of a far jump or of a new spread are drawn a moment after the turn begins.
		if (!frontLeaf || !backLeaf || !frontLeaf.classList.contains('front')) return;
		const w = stage.clientWidth / (spread ? 2 : 1),
			forward = turn.to > turn.from;
		curl = {
			front: frontLeaf,
			back: backLeaf,
			sheen: backLeaf.querySelector<HTMLElement>(':scope > .sheen'),
			under: stage.querySelector<HTMLElement>(':scope > .curl > .under'),
			clip: stage.querySelector<HTMLElement>(':scope > .curl > .clip'),
			cast: stage.querySelector<HTMLElement>(':scope > .curl > .clip > .cast'),
			w,
			h: stage.clientHeight,
			left: spread && forward ? w : 0,
			mirrored: spread && !forward,
			reversed: !spread && !forward,
			single: !spread,
			// A curled sticker is a folded copy of itself and keeps the light it has.
			lit: [frontLeaf, ...(back < 0 ? [] : [backLeaf])].flatMap((leaf, at) =>
				[
					...leaf.querySelectorAll('[data-slot="sticker"]:not(:has([data-sticker-curl])) > img')
				].map((image) => ({ image, back: at === 1 }))
			),
			shone: '',
			rest: 0
		};
		for (const name of ['--page-w', '--page-h'] as const)
			stage.style.setProperty(name, `${name === '--page-w' ? w : curl.h}px`);
	}
	function bend() {
		if (!curl) measure();
		if (!curl || !stage) return;
		const { w, h, left, mirrored, single } = curl;
		const q = curl.reversed ? 1 - progress : progress,
			arc = Math.sin(q * Math.PI);
		// The fold starts at the free edge and ends in the binding. It leans so that the corner
		// nearest the finger leads, most in the middle of the turn.
		const side = mirrored ? -1 : 1,
			ax = mirrored ? w * q : w * (1 - q),
			ay = grip.y * h;
		const lean = Math.max(-0.32, Math.min(0.32, ((grip.y > 0.5 ? 1 : -1) * 0.2 + grip.lean) * arc));
		const nx = side * Math.cos(lean),
			ny = Math.sin(lean);
		const page: Dot[] = [
			[0, 0],
			[w, 0],
			[w, h],
			[0, h]
		];
		// What is still flat, on the bound side of the fold.
		curl.front.style.clipPath = outline(keep(page, -nx, -ny, ax * nx + ay * ny));
		// The other side of the sheet, laid over it: every point mirrored in the fold.
		const along = ax * nx + ay * ny,
			a = 2 * nx * nx - 1,
			b = 2 * nx * ny,
			tx = 2 * along * nx - a * w,
			ty = 2 * along * ny - b * w;
		const matrix = `matrix(${a},${b},${-b},${a},${tx},${ty})`;
		curl.back.style.transform = matrix;
		let flap = keep(page, -nx, ny, (w - ax) * nx - ay * ny);
		// A single page turns over the edge of the book and out of sight.
		if (single) flap = keep(flap, a, -b, tx);
		curl.back.style.clipPath = outline(flap);
		// Light along the curl, and the shadows it throws on the paper around it.
		const strength = Math.min(1, arc * 1.7);
		// The curl flattens as the sheet comes down. Its light narrows onto the soft ridge every
		// page has beside the binding and dissolves into it, so nothing is switched off when
		// the turn ends.
		if (curl.sheen) {
			curl.sheen.style.transform = `translate(${w - ax}px,${ay}px) rotate(${Math.atan2(ny, -nx)}rad) translateY(-50%) scaleX(${(0.8 + 0.2 * arc).toFixed(3)})`;
			curl.sheen.style.opacity = (arc * arc * (3 - 2 * arc)).toFixed(3);
		}
		if (curl.under) {
			curl.under.style.transform = `translate(${left + ax}px,${ay}px) rotate(${Math.atan2(ny, nx)}rad) translateY(-50%) scaleX(${0.4 + strength})`;
			curl.under.style.opacity = String(strength);
		}
		if (curl.clip && curl.cast) {
			// The shadow of the folded part falls only on what still lies flat.
			const big = 4 * (w + h);
			const flat = keep(
				[
					[-big, -big],
					[big, -big],
					[big, big],
					[-big, big]
				],
				-nx,
				-ny,
				along
			);
			curl.clip.style.transform = `translateX(${left}px)`;
			curl.clip.style.clipPath = outline(flat);
			curl.cast.style.transform = matrix;
			curl.cast.style.opacity = String(strength);
		}
		shine(q, arc, side);
	}
	// The stickers on the sheet that turns catch the light as it comes round: the side being
	// lifted away from where the book's light is, the far side toward it, ending exactly there.
	// Each is repainted into the canvas it already has, in steps, and matte ones not at all.
	function shine(q: number, arc: number, side: number) {
		if (!curl?.lit.length) return;
		const ends = q <= 0 || q >= 1;
		// A slow phone paints every few frames. Both ends of the turn are always exact.
		if (!ends && curl.rest-- > 0) return;
		const step = (value: number) => Math.round(Math.max(-1, Math.min(1, value)) * 20) / 20;
		const y = step(light.y + arc * (1.2 * grip.lean - 0.2)),
			front = step(light.x - side * 1.15 * q),
			behind = step(light.x + side * 1.15 * (1 - q));
		const key = `${front} ${behind} ${y}`;
		if (key === curl.shone) return;
		curl.shone = key;
		const began = performance.now();
		for (const { image, back } of curl.lit) driveSticker(image, back ? behind : front, y);
		curl.rest = Math.min(4, Math.floor((performance.now() - began) / 5));
	}
	function unbend() {
		if (curl) {
			// Each sticker eases on from the light it has to the book's own.
			for (const { image } of curl.lit) driveSticker(image);
			for (const element of [curl.front, curl.back]) {
				element.style.clipPath = '';
				element.style.transform = '';
			}
		}
		curl = undefined;
		for (const name of ['--p', '--page-w', '--page-h']) stage?.style.removeProperty(name);
	}
	$effect(() => {
		// The pages take their places a moment after a turn begins. Fold them from the first frame.
		if (turn) tick().then(bend);
	});

	let progress = 0,
		running = 0,
		watchdog: ReturnType<typeof setTimeout> | undefined;
	function setProgress(value: number) {
		progress = Math.min(1, Math.max(0, value));
		stage?.style.setProperty('--p', String(progress));
		bend();
	}
	function begin(to: number, add = 0) {
		held = undefined;
		unbend();
		turn = { from: first, to, add };
		setProgress(0);
	}
	function finish(done: boolean, target?: number) {
		cancelAnimationFrame(running);
		clearTimeout(watchdog);
		running = 0;
		const turned = turn;
		turn = undefined;
		unbend();
		grip = { y: 0.82, lean: 0 };
		if (!turned || !done) return;
		// The new pages become real only now that the turn is through: one edit, one undo.
		if (turned.add && !grow(turned.add)) return;
		page = target ?? turned.to;
		say(turned.add ? added(turned.add) : `Page ${page + 1} of ${pages.length}`);
	}
	function grow(count: number) {
		let next = current;
		for (let i = 0; i < count; i++) next = addPage(next);
		return commit(next);
	}
	function glide(to: 0 | 1, duration: number, ease: (t: number) => number, target?: number) {
		const from = progress,
			start = performance.now();
		cancelAnimationFrame(running);
		// Frames stop in a hidden tab. The turn still ends, so the pages are never left inert.
		clearTimeout(watchdog);
		watchdog = setTimeout(() => finish(to === 1, target), duration + 250);
		const frame = (now: number) => {
			const t = Math.min(1, (now - start) / duration);
			setProgress(from + (to - from) * ease(t));
			if (t < 1) running = requestAnimationFrame(frame);
			else finish(to === 1, target);
		};
		running = requestAnimationFrame(frame);
	}
	const easeOut = (t: number) => 1 - (1 - t) ** 3;
	const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
	// Let go early, the page falls back and comes to rest with a little give.
	const settle = (t: number) => 1 - (1 - t) ** 3 * (1 - 1.6 * t) * Math.cos(t * 2.2);
	function go(index: number) {
		const target = Math.min(Math.max(0, index), Math.max(0, pages.length - 1));
		const to = spread ? target - (target % 2) : target;
		if (turn) finish(true);
		if (to === first || still() || !stage) {
			const moved = to !== first;
			page = target;
			if (moved) say(`Page ${target + 1} of ${pages.length}`);
			return;
		}
		begin(to);
		glide(1, 620, easeInOut, target);
	}
	/** One page or spread on, or back. Past the end of the owner's book this adds pages. */
	function flip(direction: 1 | -1) {
		if (turn) finish(true);
		const to = first + direction * step;
		if (to >= 0 && to <= last) return go(to);
		if (direction < 0 || !growth) return;
		if (still() || !stage) {
			if (grow(growth)) {
				page = to;
				say(added(growth));
			}
			return;
		}
		begin(to, growth);
		glide(1, 620, easeInOut);
	}
	$effect(() => {
		// A resize between one page and two ends any turn.
		void spread;
		untrack(() => finish(false));
	});

	// Drag a page across, tap an outer edge, or swipe sideways on a trackpad.
	let dropGrab: (() => void) | undefined;
	function grab(event: PointerEvent) {
		if (event.button || !event.isPrimary || running || !stage) return;
		const origin = event.target as Element;
		if (
			origin.closest(
				'input, [data-book-bar], [data-sticker-frame], button:not([data-sticker-spot], [data-book-edge]), a:not([data-sticker-spot])'
			) ||
			(editable && origin.closest('[data-sticker-spot]'))
		)
			return;
		const rect = flatly(() => stage!.getBoundingClientRect()),
			pressed = flat(event.clientX, event.clientY),
			span = rect.width * (spread ? 0.6 : 0.8),
			selecting = !!selection;
		let direction: 0 | 1 | -1 = 0,
			dead = false,
			speed = 0,
			lastX = event.clientX,
			lastT = event.timeStamp;
		dropGrab = gesture(
			event,
			(next) => {
				if (dead) return;
				const dx = next.clientX - event.clientX,
					dy = next.clientY - event.clientY;
				if (!direction) {
					if (Math.hypot(dx, dy) < 8) return;
					const to = first + (dx < 0 ? step : -step);
					if (Math.abs(dx) < 1.2 * Math.abs(dy) || to < 0 || (to > last && !growth))
						return void (dead = true);
					direction = dx < 0 ? 1 : -1;
					if (!still()) {
						begin(to, to > last ? growth : 0);
						grip.y = Math.min(0.9, Math.max(0.1, (pressed.y - rect.top) / rect.height));
					}
				}
				if (next.timeStamp > lastT)
					speed = 0.6 * speed + (0.4 * (next.clientX - lastX)) / (next.timeStamp - lastT);
				lastX = next.clientX;
				lastT = next.timeStamp;
				if (turn) {
					// Lifting or lowering the finger tips the fold with it.
					grip.lean = (-0.7 * dy) / rect.height;
					setProgress((-direction * dx) / span);
				}
			},
			(next, done) => {
				const dx = next.clientX - event.clientX;
				if (!direction) {
					// A plain tap on an outer edge turns the page.
					const edge = (pressed.x - rect.left) / rect.width;
					if (
						done &&
						!dead &&
						!selecting &&
						!origin.closest('button, a') &&
						Math.hypot(dx, next.clientY - event.clientY) < 6
					) {
						if (edge < 0.12) flip(-1);
						else if (edge > 0.88) flip(1);
					}
					return;
				}
				// The click that ends a drag is not a click on what is under it.
				const swallow = new AbortController();
				window.addEventListener(
					'click',
					(click) => {
						click.stopPropagation();
						click.preventDefault();
					},
					{ capture: true, once: true, signal: swallow.signal }
				);
				// That click, if any, is dispatched with the release. A later tap is a real one.
				setTimeout(() => swallow.abort());
				if (!turn) {
					if (done && -direction * dx > 40) flip(direction);
					return;
				}
				// A pointer that rested before letting go is not a flick.
				const fling = next.timeStamp - lastT > 90 ? 0 : -direction * speed;
				const through = done && (fling > 0.3 || (progress > 0.28 && fling > -0.3));
				if (through) glide(1, 160 + 340 * (1 - progress), easeOut);
				else glide(0, 220 + 380 * progress, settle);
			}
		);
	}
	function wheels(node: HTMLElement) {
		let sum = 0,
			lastAt = 0,
			locked = false,
			low = 0;
		function wheel(event: WheelEvent) {
			if (event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
			const to = first + (event.deltaX > 0 ? step : -step);
			// Leave the browser its own swipe when there is nowhere to turn.
			if (to < 0 || (to > last && !growth)) return;
			event.preventDefault();
			const now = event.timeStamp,
				size = Math.abs(event.deltaX);
			// One page per swipe. Its momentum only fades, so a pause or a new push is a new swipe.
			if (now - lastAt > 180 || (locked && size > low + 30)) {
				locked = false;
				sum = 0;
			}
			lastAt = now;
			low = locked ? Math.min(low, size) : size;
			if (locked) return;
			sum += event.deltaX;
			if (Math.abs(sum) < 36) return;
			locked = true;
			low = size;
			flip(event.deltaX > 0 ? 1 : -1);
		}
		node.addEventListener('wheel', wheel, { passive: false });
		return { destroy: () => node.removeEventListener('wheel', wheel) };
	}

	// What is selected, if it still exists.
	const picked = $derived.by(() => {
		const chosen = selection;
		if (!chosen) return;
		const spot = stickerBookSpots(pages[chosen.page], stickers).find(
			(spot) => spot.index === chosen.index
		);
		return spot && visible.includes(chosen.page) ? { ...chosen, spot } : undefined;
	});

	let held = $state.raw<NonNullable<StickerPageController['held']> & { page: number }>();
	let settled = $state.raw<{ page: number; index: number; nonce: number }>();
	let nonce = 0;
	const sheet = (index: number) =>
		stage?.querySelector<HTMLElement>(`[data-book-page="${index}"] [data-slot="sticker-page"]`);
	const clamp = (value: number) => Math.min(LIMITS.position, Math.max(0, Math.round(value)));
	/** The open page under a point of the flat book, or the nearest one, and the point in its units. */
	function pageAt(point: { x: number; y: number }) {
		let best: { index: number; x: number; y: number; far: number } | undefined;
		for (const index of visible) {
			const rect = flatly(() => sheet(index)?.getBoundingClientRect());
			if (!rect?.width) continue;
			const far = Math.hypot(
				Math.max(rect.left - point.x, 0, point.x - rect.right),
				Math.max(rect.top - point.y, 0, point.y - rect.bottom)
			);
			if (!best || far < best.far)
				best = {
					index,
					far,
					x: clamp(((point.x - rect.left) / rect.width) * LIMITS.position),
					y: clamp(((point.y - rect.top) / rect.height) * LIMITS.position)
				};
		}
		return best;
	}
	function land(target: number, index: number) {
		selection = { page: target, index };
		settled = { page: target, index, nonce: ++nonce };
	}
	async function focusSpot(target: number, index: number) {
		await tick();
		stage
			?.querySelector<HTMLElement>(`[data-book-page="${target}"] [data-sticker-spot="${index}"]`)
			?.focus({ preventScroll: true });
	}
	async function focusLoose(ref: StickerBookRef) {
		await tick();
		const at = pocket.findIndex((item) => sameStickerRef(item.grant, ref));
		pocketElement
			?.querySelectorAll<HTMLElement>('[data-sticker-pocket-item]')
			[at]?.focus({ preventScroll: true });
	}

	function stick(item: StickerBookItem, point?: { x: number; y: number }) {
		const hit = point ? pageAt(flat(point.x, point.y)) : undefined;
		const target = hit?.index ?? visible.find((index) => stickerBookHasRoom(current, index));
		if (target === undefined || !stickerBookHasRoom(current, target)) {
			say(pages.length ? 'This page is full' : 'Add pages first');
			return;
		}
		const count = pages[target].placements.length;
		// Without a drop point, fan new stickers out around the middle.
		const at = hit ?? {
			x: 5000 + (((count * 1700 + 2100) % 4200) - 2100),
			y: 4600 + (((count * 2300 + 1900) % 3800) - 1900)
		};
		if (!commit(fitPlacement(placeSticker(current, target, item, at), target, count, stickers)))
			return;
		land(target, count);
		say(`${item.name} stuck on page ${target + 1}`);
		if (!point) focusSpot(target, count);
	}
	function unstick(target: number, index: number, focus = false) {
		const spot = stickerBookSpots(pages[target], stickers).find((spot) => spot.index === index);
		if (!spot || !commit(removePlacement(current, target, index))) return;
		selection = undefined;
		say(`${spot.item.name} is back in the pocket`);
		if (focus) focusLoose(spot.item.grant);
	}
	function adjust(
		patch: Parameters<typeof updatePlacement>[3],
		target = picked?.page,
		index = picked?.index,
		merge = true
	) {
		if (target === undefined || index === undefined) return;
		commit(
			fitPlacement(updatePlacement(current, target, index, patch), target, index, stickers),
			merge ? `${target}:${index}:${Object.keys(patch)}` : ''
		);
	}
	const turned = (spot: StickerBookSpot) => Math.round(Number(spot.placement.rotation) || 0);
	const sized = (spot: StickerBookSpot) =>
		Math.min(LIMITS.maxScale, Math.max(LIMITS.minScale, Math.round(spot.placement.scale ?? 100)));

	function gesture(
		event: PointerEvent,
		move: (event: PointerEvent) => void,
		end: (event: PointerEvent, done: boolean) => void,
		/** The element in the hand. Its touch never scrolls the page or leaves it mid-drag. */
		node?: HTMLElement
	) {
		const done = new AbortController(),
			options = { signal: done.signal };
		if (node) {
			try {
				node.setPointerCapture(event.pointerId);
			} catch {
				// A pointer that is already gone. The window listeners below still end the gesture.
			}
			// For browsers that start a scroll despite touch-action.
			node.addEventListener(
				'touchmove',
				(touch) => {
					if (touch.cancelable) touch.preventDefault();
				},
				{ passive: false, signal: done.signal }
			);
		}
		const finish = (last: PointerEvent, ok: boolean) => {
			done.abort();
			live.delete(drop);
			end(last, ok);
		};
		/** Give the gesture up, as if the pointer had been taken away. */
		const drop = () => {
			if (!done.signal.aborted) finish(event, false);
		};
		live.add(drop);
		window.addEventListener(
			'pointermove',
			(next) => {
				if (next.pointerId === event.pointerId) move(next);
			},
			options
		);
		window.addEventListener(
			'pointerup',
			(next) => {
				if (next.pointerId === event.pointerId) finish(next, true);
			},
			options
		);
		window.addEventListener(
			'pointercancel',
			(next) => {
				if (next.pointerId === event.pointerId) finish(next, false);
			},
			options
		);
		window.addEventListener('blur', () => finish(event, false), options);
		window.addEventListener(
			'keydown',
			(key) => {
				if (key.key === 'Escape') finish(event, false);
			},
			options
		);
		return drop;
	}

	// One sticker in the hand at a time. A second finger, on the sticker or beside it, joins in.
	let handling = false;
	function press(target: number, spot: StickerBookSpot, event: PointerEvent) {
		if (event.button || !event.isPrimary || turn || handling) return;
		selection = { page: target, index: spot.index };
		const node = event.currentTarget as HTMLElement;
		try {
			node.setPointerCapture(event.pointerId);
		} catch {
			// A pointer that is already gone. The window listeners still end the gesture.
		}
		hold(target, spot, node, [event]);
	}
	/**
	 * Carries a placed sticker with the pointers given: one drags it, two move, turn and size
	 * it together. They need not be on the sticker.
	 */
	function hold(
		target: number,
		spot: StickerBookSpot,
		node: HTMLElement,
		starts: PointerEvent[],
		/** The fingers are elsewhere on the paper: the sticker turns and grows where it is. */
		remote = false
	) {
		const event = starts[0];
		const rect = flatly(() => sheet(target)?.getBoundingClientRect());
		if (!rect?.width || handling) return;
		const { x, y } = spot.placement,
			rotation = turned(spot),
			scale = sized(spot);
		// Measured once. While the sticker moves only its transform changes: no state, no layout.
		const centre = {
			x: rect.left + (x / LIMITS.position) * rect.width,
			y: rect.top + (y / LIMITS.position) * rect.height
		};
		const pocketRect = pocketElement?.getBoundingClientRect();
		const overPocket = (point: { clientX: number; clientY: number }) =>
			!!pocketRect &&
			point.clientX > pocketRect.left - 8 &&
			point.clientX < pocketRect.right + 8 &&
			point.clientY > pocketRect.top - 8 &&
			point.clientY < pocketRect.bottom + 8;
		// Plain bookkeeping for this one gesture, never read by the template.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const fingers = new Map(
			starts.map((start) => [start.pointerId, flat(start.clientX, start.clientY)])
		);
		// Where the sticker is now, relative to where it is stuck.
		let now = { dx: 0, dy: 0, twist: 0, pinch: 1 };
		const read = () => {
			const [a, b] = [...fingers.values()];
			return b
				? {
						x: (a.x + b.x) / 2,
						y: (a.y + b.y) / 2,
						angle: Math.atan2(b.y - a.y, b.x - a.x),
						reach: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
						two: true
					}
				: { x: a.x, y: a.y, angle: 0, reach: 1, two: false };
		};
		// Every time a finger arrives or leaves, the gesture starts again from where things are.
		let anchor = { ...read(), ...now };
		let moving = false,
			pinched = starts.length > 1,
			over = false,
			frame = 0;
		const draw = () => {
			frame = 0;
			node.style.setProperty('--drag-x', `${now.dx}px`);
			node.style.setProperty('--drag-y', `${now.dy}px`);
			node.style.setProperty('--twist', `${now.twist}rad`);
			node.style.setProperty('--pinch', String(now.pinch));
			pocketElement?.toggleAttribute('data-sticker-over', over);
		};
		function lift() {
			if (moving) return;
			moving = true;
			held = { page: target, index: spot.index, x, y, rotation, scale, moving: true };
		}
		function follow() {
			const at = read();
			if (at.two && anchor.two) {
				let turnBy = at.angle - anchor.angle;
				turnBy -= 2 * Math.PI * Math.round(turnBy / (2 * Math.PI));
				// Within what a placement may be: 50 to 200 percent.
				const pinch = Math.min(
					LIMITS.maxScale / scale,
					Math.max(LIMITS.minScale / scale, (anchor.pinch * at.reach) / anchor.reach)
				);
				// The point between the fingers stays under them: the sticker turns and grows around it.
				const k = pinch / anchor.pinch,
					cos = Math.cos(turnBy),
					sin = Math.sin(turnBy),
					ox = remote ? 0 : centre.x + anchor.dx - anchor.x,
					oy = remote ? 0 : centre.y + anchor.dy - anchor.y;
				now = {
					dx: (remote ? anchor.dx + at.x - anchor.x : at.x - centre.x) + k * (ox * cos - oy * sin),
					dy: (remote ? anchor.dy + at.y - anchor.y : at.y - centre.y) + k * (ox * sin + oy * cos),
					twist: anchor.twist + turnBy,
					pinch
				};
			} else now = { ...now, dx: anchor.dx + at.x - anchor.x, dy: anchor.dy + at.y - anchor.y };
			if (!frame) frame = requestAnimationFrame(draw);
		}
		const done = new AbortController(),
			options = { signal: done.signal };
		handling = true;
		settleLean();
		if (pinched) lift();
		const drop = () => end(event, false);
		live.add(drop);
		function end(last: { clientX: number; clientY: number }, ok: boolean) {
			if (done.signal.aborted) return;
			done.abort();
			live.delete(drop);
			handling = false;
			settleLean();
			cancelAnimationFrame(frame);
			for (const name of ['--drag-x', '--drag-y', '--twist', '--pinch'])
				node.style.removeProperty(name);
			pocketElement?.removeAttribute('data-sticker-over');
			held = undefined;
			if (!moving || !ok) return;
			// Only the sticker that was picked up: never another one that has its number now.
			const there = pages[target]?.placements?.[spot.index];
			if (!there || !sameStickerRef(there.grant, spot.item.grant)) return;
			if (!pinched && overPocket(last)) return unstick(target, spot.index);
			const hit = pageAt({ x: centre.x + now.dx, y: centre.y + now.dy });
			if (!hit) return;
			const moved = movePlacement(current, target, spot.index, hit.index, hit);
			if (moved.book === current && hit.index !== target) say('That page is full');
			let next = moved.book;
			if (pinched)
				next = updatePlacement(next, moved.page, moved.index, {
					scale: scale * now.pinch,
					rotation: rotation + (now.twist * 1800) / Math.PI
				});
			// One edit for the whole gesture, however many fingers came and went.
			if (commit(fitPlacement(next, moved.page, moved.index, stickers)))
				land(moved.page, moved.index);
		}
		window.addEventListener(
			'pointermove',
			(next) => {
				const finger = fingers.get(next.pointerId);
				if (!finger) return;
				Object.assign(finger, flat(next.clientX, next.clientY));
				if (!moving && Math.hypot(finger.x - anchor.x, finger.y - anchor.y) < 5) return;
				lift();
				over = fingers.size === 1 && !pinched && overPocket(next);
				follow();
			},
			options
		);
		// A second finger anywhere on the book, so that a small sticker can be pinched too.
		window.addEventListener(
			'pointerdown',
			(next) => {
				if (next.pointerType !== 'touch' || fingers.size !== 1 || fingers.has(next.pointerId))
					return;
				if (!root?.contains(next.target as Node)) return;
				next.preventDefault();
				next.stopPropagation();
				fingers.set(next.pointerId, flat(next.clientX, next.clientY));
				pinched = true;
				over = false;
				lift();
				anchor = { ...read(), ...now };
				if (!frame) frame = requestAnimationFrame(draw);
			},
			{ capture: true, signal: done.signal }
		);
		const release = (next: PointerEvent) => {
			if (!fingers.delete(next.pointerId)) return;
			if (!fingers.size) return end(next, next.type === 'pointerup');
			// A finger that lifts, or is lost, leaves the other one holding the sticker as it is.
			anchor = { ...read(), ...now };
		};
		window.addEventListener('pointerup', release, options);
		window.addEventListener('pointercancel', release, options);
		window.addEventListener('blur', () => end(event, false), options);
		window.addEventListener(
			'keydown',
			(key) => {
				if (key.key === 'Escape') end(event, false);
			},
			options
		);
		// For browsers that start a scroll or a zoom despite touch-action.
		window.addEventListener(
			'touchmove',
			(touch) => {
				if (touch.cancelable) touch.preventDefault();
			},
			{ passive: false, signal: done.signal }
		);
	}
	function handle(
		kind: 'rotate' | 'scale',
		target: number,
		spot: StickerBookSpot,
		event: PointerEvent
	) {
		if (event.button || !event.isPrimary) return;
		event.preventDefault();
		event.stopPropagation();
		const rect = flatly(() => sheet(target)?.getBoundingClientRect());
		if (!rect?.width) return;
		const cx = rect.left + (spot.placement.x / LIMITS.position) * rect.width,
			cy = rect.top + (spot.placement.y / LIMITS.position) * rect.height;
		const from0 = (e: PointerEvent) => {
			const at = flat(e.clientX, e.clientY);
			return { x: at.x - cx, y: at.y - cy };
		};
		const angle = (e: PointerEvent) => Math.atan2(from0(e).y, from0(e).x),
			reach = (e: PointerEvent) => Math.hypot(from0(e).x, from0(e).y) || 1;
		const from = { angle: angle(event), reach: reach(event) };
		const base = {
			page: target,
			index: spot.index,
			x: spot.placement.x,
			y: spot.placement.y,
			rotation: turned(spot),
			scale: sized(spot),
			moving: false
		};
		gesture(
			event,
			(next) => {
				if (kind === 'rotate') {
					let rotation = base.rotation + ((angle(next) - from.angle) * 1800) / Math.PI;
					// Catch on every 15 degrees.
					const near = Math.round(rotation / 150) * 150;
					if (Math.abs(rotation - near) < 28) rotation = near;
					held = { ...base, rotation };
				} else
					held = {
						...base,
						scale: Math.min(
							LIMITS.maxScale,
							Math.max(LIMITS.minScale, (base.scale * reach(next)) / from.reach)
						)
					};
			},
			(_, done) => {
				const drag = held;
				held = undefined;
				if (!done || !drag) return;
				adjust(
					kind === 'rotate' ? { rotation: drag.rotation } : { scale: drag.scale },
					target,
					spot.index,
					false
				);
			}
		);
	}
	function key(target: number, shown: StickerBookSpot, event: KeyboardEvent) {
		if (event.altKey || event.ctrlKey || event.metaKey) return;
		// Read the book as it is now: key repeats can arrive faster than the page is drawn.
		const spot = { ...shown, placement: pages[target]?.placements[shown.index] ?? shown.placement };
		const far = event.shiftKey ? 500 : 100;
		const { x, y } = spot.placement;
		const moves: Record<string, () => void> = {
			ArrowLeft: () => adjust({ x: x - far }, target, spot.index),
			ArrowRight: () => adjust({ x: x + far }, target, spot.index),
			ArrowUp: () => adjust({ y: y - far }, target, spot.index),
			ArrowDown: () => adjust({ y: y + far }, target, spot.index),
			'[': () => adjust({ rotation: turned(spot) - 150 }, target, spot.index),
			']': () => adjust({ rotation: turned(spot) + 150 }, target, spot.index),
			'-': () => adjust({ scale: sized(spot) - 10 }, target, spot.index),
			'+': () => adjust({ scale: sized(spot) + 10 }, target, spot.index),
			'=': () => adjust({ scale: sized(spot) + 10 }, target, spot.index),
			// What the pointer does by moving a sticker, and what only keys can do.
			'.': () => commit(stackPlacement(current, target, spot.index, 'front')),
			',': () => commit(stackPlacement(current, target, spot.index, 'back')),
			c: () => adjust({ peeling: spot.placement.peeling !== true }, target, spot.index, false),
			s: () => star(spot.item),
			i: () => oninspect?.(spot.item),
			Delete: () => unstick(target, spot.index, true),
			Backspace: () => unstick(target, spot.index, true),
			Escape: () => (selection = undefined)
		};
		const move = moves[event.key];
		if (!move) return;
		event.preventDefault();
		event.stopPropagation();
		if (event.key !== 'Escape') selection = { page: target, index: spot.index };
		move();
	}
	function controller(index: number): StickerPageController | undefined {
		if (!editable) return;
		return {
			selected: picked?.page === index ? picked.index : undefined,
			held: held?.page === index ? held : undefined,
			settled: settled?.page === index ? settled : undefined,
			onpress: (spot, event) => press(index, spot, event),
			onpick: (spot) =>
				(selection =
					picked?.page === index && picked.index === spot.index
						? undefined
						: { page: index, index: spot.index }),
			onkey: (spot, event) => key(index, spot, event),
			onhandle: (kind, spot, event) => handle(kind, index, spot, event),
			ontitle: (text) => commit(titlePage(current, index, text))
		};
	}

	function shortcuts(event: KeyboardEvent) {
		if ((event.target as Element).closest?.('input, textarea, [contenteditable]')) return;
		if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
			const back = event.key === 'ArrowLeft' || event.key === 'PageUp',
				on = event.key === 'ArrowRight' || event.key === 'PageDown',
				end = event.key === 'Home' || event.key === 'End';
			if ((back || on || end) && !(event.target as Element).closest?.('[role="menu"]')) {
				event.preventDefault();
				if (end) go(event.key === 'Home' ? 0 : last);
				else flip(on ? 1 : -1);
				return;
			}
		}
		if (!editable || !(event.ctrlKey || event.metaKey) || event.altKey) return;
		const letter = event.key.toLowerCase();
		if (letter === 'z' && !event.shiftKey) undo();
		else if ((letter === 'z' && event.shiftKey) || letter === 'y') redo();
		else return;
		event.preventDefault();
	}
	$effect(() => {
		if (!selection) return;
		// A press anywhere else on the page lets go of the sticker.
		const away = (event: PointerEvent) => {
			const target = event.target as Element;
			if (!root?.contains(target) && !target.closest?.('[data-slot="menu"]')) selection = undefined;
		};
		window.addEventListener('pointerdown', away, true);
		return () => window.removeEventListener('pointerdown', away, true);
	});
	// While a sticker is selected, two fingers anywhere on the pages move, turn and size it,
	// so the fingers never have to cover a small sticker.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const loose = new Map<number, PointerEvent>();
	$effect(() => {
		if (!root || !editable || !picked) return;
		const node = root,
			chosen = picked;
		const off = new AbortController(),
			options = { signal: off.signal, capture: true };
		const paper = (event: PointerEvent) => {
			const target = event.target as Element;
			return (
				event.pointerType === 'touch' &&
				!!stage?.contains(target) &&
				!target.closest('[data-sticker-spot], [data-sticker-frame], button, a, input')
			);
		};
		node.addEventListener(
			'pointerdown',
			(event) => {
				if (handling || turn?.add || !paper(event)) return;
				loose.set(event.pointerId, event);
				if (loose.size < 2) return;
				const spot = stage?.querySelector<HTMLElement>(
					`[data-book-page="${chosen.page}"] [data-sticker-spot="${chosen.index}"]`
				);
				const starts = [...loose.values()].slice(0, 2);
				loose.clear();
				if (!spot) return;
				event.preventDefault();
				event.stopPropagation();
				// The first finger may have begun to turn the page. It lets go of it.
				dropGrab?.();
				joined = true;
				hold(chosen.page, chosen.spot, spot, starts, true);
			},
			options
		);
		const lifted = (event: PointerEvent) => void loose.delete(event.pointerId);
		window.addEventListener('pointerup', lifted, options);
		window.addEventListener('pointercancel', lifted, options);
		// Two fingers on the book are ours, not the browser's zoom or scroll.
		const mine = (event: Event) => {
			if ((!('touches' in event) || (event as TouchEvent).touches.length > 1) && event.cancelable)
				event.preventDefault();
		};
		node.addEventListener('touchmove', mine, { passive: false, signal: off.signal });
		node.addEventListener('gesturestart', mine, { passive: false, signal: off.signal });
		return () => {
			off.abort();
			loose.clear();
		};
	});
	// A finger on blank paper lets go of the selected sticker when it lifts again, not when it
	// lands: a second finger may be on its way.
	let joined = false;
	function clear(event: PointerEvent) {
		if (
			!selection ||
			(event.target as Element).closest?.(
				'[data-sticker-spot], [data-sticker-frame], [data-book-bar], [data-slot="menu"], [data-sticker-pocket-item], [data-sticker-star]'
			)
		)
			return;
		if (event.pointerType !== 'touch' || !editable) return void (selection = undefined);
		joined = false;
		const was = selection,
			done = new AbortController();
		const drop = () => {
			done.abort();
			live.delete(drop);
		};
		live.add(drop);
		const up = (next: PointerEvent) => {
			if (next.pointerId !== event.pointerId) return;
			drop();
			// Taken by a scroll, or joined by a second finger: the sticker stays selected.
			if (next.type === 'pointerup' && !joined && !handling && selection === was)
				selection = undefined;
		};
		window.addEventListener('pointerup', up, { signal: done.signal });
		window.addEventListener('pointercancel', up, { signal: done.signal });
	}

	function show(ref: StickerBookRef) {
		for (const [index, target] of pages.entries()) {
			const spot = stickerBookSpots(target, stickers).find((spot) =>
				sameStickerRef(spot.item.grant, ref)
			);
			if (!spot) continue;
			go(index);
			selection = { page: index, index: spot.index };
			return;
		}
		focusLoose(ref);
	}
	function insert(at: number) {
		if (commit(addPage(current, at))) {
			go(at);
			say(`Page ${at + 1} added`);
		}
	}
	function start() {
		if (grow(Math.min(2, LIMITS.pages - pages.length))) {
			page = 0;
			say(added(2));
		}
	}
	function shift(from: number, to: number) {
		if (commit(movePage(current, from, to))) {
			selection = undefined;
			page = to;
			say(`Page moved to ${to + 1}`);
		}
	}
	function drop(index: number) {
		if (commit(removePage(current, index, stickers))) {
			selection = undefined;
			page = Math.max(0, Math.min(index, pages.length - 1));
			say('Page removed');
		}
	}
	const landing = (item: StickerBookItem) =>
		(sheet(visible[0])?.clientWidth ?? 0) * stickerBookSize(undefined, item);
	// One strip under the book: favorites first, in their order, then the loose stickers.
	// A favorite that is stuck on a page is listed as a way back to it, never as a second copy.
	const starred = $derived(stickerBookFavorites(current, stickers).refs);
	const strip = $derived.by(() => {
		if (!editable) return pocket;
		const first = starred.flatMap(
			(ref) => stickers.find((item) => sameStickerRef(item.grant, ref)) ?? []
		);
		return [
			...first,
			...pocket.filter((item) => !first.some((other) => sameStickerRef(other.grant, item.grant)))
		];
	});
	const placedStars = $derived(
		starred.filter((ref) => !pocket.some((item) => sameStickerRef(item.grant, ref)))
	);
	function star(item: StickerBookItem) {
		const on = starred.some((ref) => sameStickerRef(ref, item.grant));
		if (commit(toggleFavorite(current, item.grant, stickers)))
			say(`${item.name} ${on ? 'is no longer a favorite' : 'is a favorite'}`);
	}
	async function keepFocus() {
		await tick();
		// A button that has just been disabled keeps the focus in some browsers but gets no keys.
		const active = document.activeElement;
		if (root && (!root.contains(active) || active?.matches(':disabled')))
			root.focus({ preventScroll: true });
	}
</script>

{#snippet leaf(index: number, side: 'left' | 'right' | 'single', preload: boolean, plain: boolean)}
	{#if index < pages.length}
		<StickerPage
			page={pages[index]}
			{stickers}
			number={index + 1}
			{side}
			light={preload ? STICKER_REST_LIGHT : light}
			{preload}
			{plain}
			oninspect={editable ? undefined : oninspect}
			controller={controller(index)}
		>
			{#snippet actions()}
				{#if editable}
					<Menu label={`Page ${index + 1}`} align={side === 'left' ? 'start' : 'end'}>
						{#snippet trigger({ props })}<IconButton
								{...props}
								size="sm"
								label={`Page ${index + 1} options`}><Icon img={Ellipsis} size={18} /></IconButton
							>{/snippet}
						<MenuItem
							icon={FilePlus}
							disabled={pages.length >= LIMITS.pages}
							onselect={() => insert(index + 1)}>Add page after</MenuItem
						>
						<MenuItem
							icon={ArrowLeft}
							disabled={index === 0}
							onselect={() => shift(index, index - 1)}>Move earlier</MenuItem
						>
						<MenuItem
							icon={ArrowRight}
							disabled={index === pages.length - 1}
							onselect={() => shift(index, index + 1)}>Move later</MenuItem
						>
						<MenuSeparator />
						<MenuItem
							icon={Trash2}
							destructive
							disabled={!canRemovePage(current, index, stickers)}
							onselect={() => drop(index)}>Remove page</MenuItem
						>
					</Menu>
				{/if}
			{/snippet}
		</StickerPage>
	{:else if !pages.length}
		<button
			type="button"
			class="blank border-base-300 text-base-600 hover:border-base-400 hover:text-base-950 dark:border-base-700 dark:text-base-400 dark:hover:border-base-600 dark:hover:text-base-50"
			onclick={start}
		>
			<Icon img={Plus} size={22} />Add pages
		</button>
	{:else if turn?.add}
		<!-- Pages that exist once this turn is through. -->
		<StickerPage page={{ placements: [] }} stickers={[]} number={index + 1} {side} />
	{/if}
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={root}
	data-slot="sticker-book"
	data-spread={spread ? '' : undefined}
	class={['sticker-book [--curl-light:0.24] dark:[--curl-light:0.03]', paperTone, className]}
	style={`--sticker-light-x:${light.x};--sticker-light-y:${light.y}`}
	tabindex="-1"
	onpointermove={track}
	onpointerleave={() => rest('mouse')}
	onpointerdown={clear}
	onkeydown={shortcuts}
	onfocusin={refocus}
	onfocusout={refocus}
>
	<div bind:this={lean} class="lean">
		{#if pages.length}<div bind:this={ground} class="ground" aria-hidden="true"></div>{/if}
		<div bind:this={block} class="block bg-base-300 dark:bg-base-950" class:empty={!pages.length}>
			<div
				bind:this={stage}
				class="stage"
				data-turning={turn ? '' : undefined}
				data-selecting={picked ? '' : undefined}
				onpointerdown={grab}
				use:wheels
			>
				{#if !pages.length && !editable}
					<p class="none text-base-600 dark:text-base-400">No pages yet</p>
				{/if}
				{#each shown as index (index)}
					{@const place = role(index)}
					<div
						class={['leaf', place]}
						data-book-page={index}
						inert={!place || !!turn}
						aria-hidden={!place}
					>
						{@render leaf(
							index,
							spread ? (index % 2 ? 'right' : 'left') : 'single',
							!place,
							// A page that comes into view cold stays plain until the turn is through: no
							// material is built while a sheet is moving.
							!warm.includes(index) &&
								(!place || (!!turn && index !== turn.from && !(spread && index === turn.from + 1)))
						)}
						<span class="sheen" aria-hidden="true"></span>
					</div>
				{/each}
				{#if turn}
					<!-- The back of a single page, and the shadows of the curl. -->
					{#if !spread}<div class="flap" aria-hidden="true"><span class="sheen"></span></div>{/if}
					<div class="curl" aria-hidden="true">
						<span class="under"></span>
						<span class="clip"><span class="cast"></span></span>
					</div>
				{/if}
				{#if pages.length > 1 || growth}
					<button
						type="button"
						class="edge previous text-base-700 dark:text-base-200"
						data-book-edge
						aria-label="Previous page"
						disabled={first <= 0}
						onclick={() => {
							flip(-1);
							keepFocus();
						}}><Icon img={ChevronLeft} size={18} /></button
					>
					<button
						type="button"
						class="edge next text-base-700 dark:text-base-200"
						data-book-edge
						aria-label={first >= last && growth ? 'Add pages' : 'Next page'}
						disabled={first >= last && !growth}
						onclick={() => {
							flip(1);
							keepFocus();
						}}><Icon img={first >= last && growth ? Plus : ChevronRight} size={18} /></button
					>
				{/if}
			</div>
			{#if editable && (undos.length || redos.length)}
				<div class="history" data-book-bar>
					<IconButton
						size="sm"
						label="Undo"
						disabled={!undos.length}
						onclick={() => {
							undo();
							keepFocus();
						}}><Icon img={Undo2} size={17} /></IconButton
					>
					<IconButton
						size="sm"
						label="Redo"
						disabled={!redos.length}
						onclick={() => {
							redo();
							keepFocus();
						}}><Icon img={Redo2} size={17} /></IconButton
					>
				</div>
			{/if}
		</div>
	</div>

	{#if editable || pocket.length}
		<div class="trays">
			<StickerPocket
				bind:ref={pocketElement}
				stickers={strip}
				{editable}
				{light}
				favorites={editable ? starred : undefined}
				shortcuts={editable ? placedStars : undefined}
				starrable={starred.length < LIMITS.favorites}
				onstar={editable ? star : undefined}
				target={() => stage}
				size={landing}
				ondrop={(item, point) => stick(item, point)}
				onpick={editable
					? (item) =>
							pocket.some((other) => sameStickerRef(other.grant, item.grant))
								? stick(item)
								: show(item.grant)
					: oninspect}
				class="pocket"
			/>
		</div>
	{/if}
	<p class="sr-only" role="status">{message}</p>
</div>

<style>
	.sticker-book {
		--page-max: min(34rem, max(15rem, calc((100dvh - var(--sticker-book-offset, 15rem)) * 6 / 7)));
		display: grid;
		justify-items: center;
		gap: 0.75rem;
		width: 100%;
		min-width: 0;
	}
	/* The cover and the stack of sheets under the open pages. */
	.lean {
		position: relative;
		width: min(100%, calc(var(--page-max) + 14px));
	}
	.sticker-book[data-spread] .lean {
		width: min(100%, calc(var(--page-max) * 2 + 14px));
	}
	.block {
		box-sizing: border-box;
		padding: 6px 7px 11px;
		border-radius: clamp(12px, 3vw, 24px);
	}
	/* The book's shadow on the table. It stays put while the book leans over it. */
	.ground {
		position: absolute;
		inset: 0;
		border-radius: clamp(12px, 3vw, 24px);
		pointer-events: none;
		box-shadow:
			0 1px 1px rgb(0 0 0 / 0.1),
			0 10px 22px -8px rgb(0 0 0 / 0.28),
			0 28px 50px -22px rgb(0 0 0 / 0.3);
	}
	.stage {
		position: relative;
		aspect-ratio: 6 / 7;
		perspective: 2400px;
		touch-action: pan-y;
		border-radius: clamp(8px, 2.6cqw, 18px);
		box-shadow:
			0 1px 0 color-mix(in srgb, var(--paper) 80%, black),
			0 2px 0 var(--paper),
			0 3px 0 color-mix(in srgb, var(--paper) 80%, black),
			0 4px 0 var(--paper),
			0 5px 0 color-mix(in srgb, var(--paper) 72%, black);
	}
	.sticker-book[data-spread] .stage {
		aspect-ratio: 12 / 7;
	}
	.leaf {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		visibility: hidden;
		backface-visibility: hidden;
		-webkit-backface-visibility: hidden;
	}
	.sticker-book[data-spread] .leaf {
		width: 50%;
	}
	.leaf.left,
	.leaf.right,
	.leaf.only {
		visibility: visible;
		z-index: 1;
	}
	.sticker-book[data-spread] .leaf.right {
		left: 50%;
	}
	/* The page of a sticker that is carried or selected stays above its neighbour, so the
	   sticker and its handles show whole over the fold. */
	.leaf:has(:global([data-holding])),
	.leaf:has(:global([data-selected])) {
		z-index: 3;
	}
	/* A turning sheet is folded by clips and transforms set from the drag or the glide. */
	.leaf.turn {
		z-index: 5;
		will-change: clip-path;
	}
	.leaf.reveal {
		visibility: visible;
		z-index: 0;
	}
	.leaf.back,
	.flap {
		z-index: 7;
		transform-origin: 0 0;
		will-change: transform, clip-path;
	}
	/* Nothing of the far side shows until it has been folded into place. */
	.leaf.back,
	.leaf.lay,
	.flap {
		clip-path: polygon(0 0);
	}
	.flap {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		overflow: hidden;
		border-radius: clamp(8px, 2.6cqw, 18px);
		background: color-mix(in srgb, var(--paper) 93%, black);
	}
	/* Light rolling over the curl, on the far side of the sheet. */
	.sheen {
		display: none;
		position: absolute;
		z-index: 3;
		top: 0;
		left: 0;
		width: calc(var(--page-w, 100px) * 0.42);
		height: calc(var(--page-h, 100px) * 3);
		transform-origin: 0 0;
		opacity: 0;
		pointer-events: none;
		background: linear-gradient(
			to right,
			rgb(0 0 0 / 0.16),
			rgb(0 0 0 / 0.04) 9%,
			rgb(255 255 255 / var(--curl-light, 0.24)) 24%,
			rgb(255 255 255 / calc(var(--curl-light, 0.24) * 0.3)) 46%,
			rgb(0 0 0 / 0.035) 74%,
			transparent
		);
	}
	.leaf.back > .sheen,
	.flap > .sheen {
		display: block;
	}
	.curl {
		position: absolute;
		inset: 0;
		z-index: 6;
		overflow: hidden;
		border-radius: clamp(8px, 2.6cqw, 18px);
		pointer-events: none;
	}
	/* The shade the curl throws on the page it uncovers. */
	.under {
		position: absolute;
		top: 0;
		left: 0;
		width: calc(var(--page-w, 100px) * 0.16);
		height: calc(var(--page-h, 100px) * 3);
		transform-origin: 0 0;
		opacity: 0;
		will-change: transform, opacity;
		background: linear-gradient(to right, rgb(0 0 0 / 0.3), rgb(0 0 0 / 0.1) 35%, transparent);
	}
	/* And the soft shadow of the folded part on the paper it lies over. */
	.clip {
		position: absolute;
		top: 0;
		left: 0;
		width: var(--page-w, 100px);
		height: var(--page-h, 100px);
	}
	.cast {
		position: absolute;
		inset: 0;
		transform-origin: 0 0;
		opacity: 0;
		will-change: transform, opacity;
		border-radius: clamp(8px, 2.6cqw, 18px);
		box-shadow: 0 0 calc(var(--page-w, 100px) * 0.07) rgb(0 0 0 / 0.34);
	}
	.stage[data-turning] {
		cursor: grabbing;
	}
	.blank,
	.none {
		box-sizing: border-box;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 0.375rem;
		width: 100%;
		height: 100%;
		margin: 0;
		font: inherit;
		font-size: 0.8125rem;
		font-weight: 500;
		background: none;
	}
	.blank {
		border-width: 1.5px;
		border-style: dashed;
		border-radius: clamp(8px, 2.6cqw, 18px);
		cursor: pointer;
		transition:
			color 120ms,
			border-color 120ms;
	}
	.blank:focus-visible {
		outline: 2px solid var(--accent-500, currentColor);
		outline-offset: -4px;
	}
	.block.empty,
	.block.empty .stage {
		box-shadow: none;
		background: none;
	}
	/* Real buttons for the keyboard. Taps and drags on the edges go to the page itself. */
	.edge {
		position: absolute;
		z-index: 6;
		top: 50%;
		display: grid;
		place-items: center;
		width: 1.75rem;
		height: 3.5rem;
		margin-top: -1.75rem;
		padding: 0;
		border: 0;
		border-radius: 999px;
		background: none;
		opacity: 0.32;
		cursor: pointer;
		touch-action: pan-y;
		transition: opacity 160ms;
		-webkit-tap-highlight-color: transparent;
	}
	.edge.previous {
		left: 0.125rem;
	}
	.edge.next {
		right: 0.125rem;
	}
	/* A selected sticker's handles can sit at the page edge: they come first. */
	.edge:disabled,
	.stage[data-turning] .edge,
	.stage[data-selecting] .edge:not(:focus-visible) {
		opacity: 0;
		pointer-events: none;
	}
	.edge:hover {
		opacity: 0.8;
	}
	.edge:focus-visible {
		opacity: 1;
		outline: 2px solid var(--accent-500, currentColor);
		outline-offset: -2px;
	}
	.block {
		position: relative;
	}
	.history {
		position: absolute;
		z-index: 7;
		top: 0.625rem;
		right: 0.75rem;
		display: flex;
		gap: 0.125rem;
	}
	.sticker-book:focus {
		outline: none;
	}

	.trays {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.625rem 0.875rem;
		width: min(100%, calc(var(--page-max) * 2 + 14px));
		min-width: 0;
	}
	.trays > :global(.pocket) {
		flex: 1 1 16rem;
	}
</style>
