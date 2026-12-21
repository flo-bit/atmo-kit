<script lang="ts">
	import { getCDNImageBlobUrl } from './atproto-helpers.js';
	import { getEventThumbnail, type EventMediaUrl } from './event-media.js';
	import { Avatar, Button, ToggleGroup, ToggleGroupItem } from '../index.js';
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import { InlineEditor, RichTextEditor, type Editor } from '../index.js';
	import { linkEmbedOptions, selectLinkEmbeds } from '../embeds/context.js';
	import { eventLinkEmbed } from './event-link-embed.js';
	import DateTimePicker from '../components/DateTimePicker.svelte';
	import TimezonePicker from '../components/TimezonePicker.svelte';
	import type { FlatEventRecord } from './contrail.js';
	import ThemeApply from './ThemeApply.svelte';
	import ThemeBackground from './ThemeBackground.svelte';
	import type { EventTheme } from './theme.js';

	import { hashSeed } from './thumbnails/designs.js';
	import ThumbnailSection from './editor/ThumbnailSection.svelte';
	import LocationSection from './editor/LocationSection.svelte';
	import LinksSection from './editor/LinksSection.svelte';
	import ThemeSection from './editor/ThemeSection.svelte';
	import RecurringModal from './editor/RecurringModal.svelte';
	import type {
		EventEditorPrefill,
		EventLocation,
		EventMode,
		Visibility,
		VisibilityOption
	} from './editor/types';
	import { eventForm } from './editor/form.svelte.js';
	import {
		coverDate,
		coverPreset,
		defaultStart,
		endAfterStart,
		importedValues,
		invalidReason,
		newEventValues,
		recordToValues,
		type EventFormValues
	} from './editor/values.js';
	import { saveEvent } from './editor/save';
	import { LocationValidationError } from './editor/location';
	import { isEventSaveError } from './editor/adapter';
	import type { EditorAdapter, EditorViewer } from './editor/adapter';
	import { eventDraftStorageKey, recordVersion } from './editor/draft.js';
	import { eventDrafts } from './editor/drafts.svelte.js';

	let {
		eventData = null,
		actorDid,
		rkey,
		adapter,
		viewer,
		initialTheme,
		prefill = null,
		mediaUrl = getCDNImageBlobUrl,
		visibility = $bindable('public'),
		visibilityOptions = ['public', 'unlisted'],
		confirmVisibility,
		headerAction,
		eventPage,
		draftKey
	}: {
		eventData: FlatEventRecord | null;
		actorDid: string;
		rkey: string;
		adapter: EditorAdapter;
		viewer: EditorViewer;
		/** App-owned page options. The adapter persists any additional record fields. */
		eventPage?: Snippet;
		/** Override default theme for new events (e.g. inherit embedder's palette). */
		initialTheme?: Partial<EventTheme>;
		/** Autofill payload for new events (e.g. imported from Luma/Meetup). */
		prefill?: EventEditorPrefill | null;
		/** Where the editor loads the event's current image from; the public CDN by default. */
		mediaUrl?: EventMediaUrl;
		/**
		 * Who can see the event. Bind it to follow the host's choice. An existing event's record sets
		 * it to Public or Unlisted, unless it is `'private'`.
		 */
		visibility?: Visibility;
		/**
		 * The choices the switch offers, in order. Public and Unlisted by default. A string keeps the
		 * kit's words; an option can reword a choice or show it as unavailable, with the reason.
		 */
		visibilityOptions?: readonly (Visibility | VisibilityOption)[];
		/** Asked before the choice changes; returning false keeps the current one. */
		confirmVisibility?: (next: Visibility) => boolean | Promise<boolean>;
		/**
		 * Keeps unsaved changes in this browser under this key, and offers them again when an editor
		 * opens with the same key. Off without one. The key names the signed-in account, where the
		 * event is posted and which event it is, such as `${account}:new` or `${account}:${uri}`.
		 * Never build it from `viewer.did` alone, which can be a group. Read once, when the editor
		 * mounts: render the editor again (`{#key}`) to change it.
		 */
		draftKey?: string;
		/** Action at the right of the draft notice, inside the editor form. */
		headerAction?: Snippet;
	} = $props();

	let isNew = $derived(eventData === null);

	// The form opens with a new event's values, from the prefill if there is one, so the title
	// editor and date inputs see them on their first render. An existing event shows its name at
	// once and loads the rest of its record on mount.
	const viewerTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
	const form = eventForm(
		untrack(() => {
			const blank = newEventValues({
				timezone: viewerTimezone,
				visibility,
				prefill: eventData ? null : prefill,
				theme: eventData ? undefined : initialTheme
			});
			return eventData
				? { ...blank, name: eventData.name ?? '', cover: { kind: 'none' as const } }
				: blank;
		})
	);
	let images = $derived(adapter.features.images !== false);
	const embedOptions = linkEmbedOptions();
	/** As on the event page: the app's embeds, plus cards for links to other events. */
	let descriptionEmbeds = $derived.by(() => {
		const loadEvent = adapter.linkedRecords?.getEvent;
		const origin = globalThis.location?.origin;
		return [
			...(loadEvent
				? [
						eventLinkEmbed({
							loadEvent,
							origins: [...new Set(['https://atmo.rsvp', ...(origin ? [origin] : [])])],
							skip: (link) =>
								link.rkey === rkey && (link.actor === actorDid || link.actor === viewer.handle)
						})
					]
				: []),
			...selectLinkEmbeds(true, embedOptions())
		];
	});
	let showVisibility = $derived(adapter.features.visibility !== false);
	const VISIBILITY_LABELS: Record<Visibility, string> = {
		public: 'Public',
		unlisted: 'Unlisted',
		private: 'Private'
	};
	const VISIBILITY_DESCRIPTIONS: Record<Visibility, string> = {
		public: 'Anyone can view and it appears in discovery.',
		unlisted: 'Public to anyone with the link, but hidden from discovery.',
		private: 'Only people you invite can see it.'
	};
	let switchOptions = $derived(
		visibilityOptions.map((option) => {
			const { value, label, description, unavailable }: VisibilityOption =
				typeof option === 'string' ? { value: option } : option;
			return {
				value,
				label: label?.trim() || VISIBILITY_LABELS[value],
				description: description?.trim() || VISIBILITY_DESCRIPTIONS[value],
				unavailable: unavailable?.trim() || undefined
			};
		})
	);
	let visibilityDescription = $derived(
		switchOptions.find((option) => option.value === form.values.visibility)?.description ??
			VISIBILITY_DESCRIPTIONS[form.values.visibility]
	);
	// Each reason shows once, even when several choices share it.
	let unavailableReasons = $derived([
		...new Set(switchOptions.flatMap((option) => (option.unavailable ? [option.unavailable] : [])))
	]);
	const uid = $props.id();
	const unavailableReason = (value: Visibility) =>
		switchOptions.find((option) => option.value === value)?.unavailable;
	/**
	 * The one way the visibility changes. The page reads the bound prop and a save reads the form,
	 * so the two are only ever written here, together. Anything that sets the visibility, such as
	 * restoring saved values, calls this and never writes `form.values.visibility` itself.
	 */
	function setVisibility(next: Visibility) {
		if (visibility !== next) visibility = next;
		form.values.visibility = next;
	}
	// The page can change the bound prop too; the form follows it.
	$effect.pre(() => setVisibility(visibility));
	/** Counts the choices asked for, so a later one supersedes an answer still on its way. */
	let asked = 0;
	/**
	 * The one rule for whether the host can pick `value` now: the switch is shown, and offers that
	 * choice as available. The restore line and a late answer both go by it.
	 */
	const canPick = (value: Visibility | undefined) =>
		showVisibility && switchOptions.some((option) => option.value === value && !option.unavailable);
	/**
	 * Asks for `next` the page's way, without changing anything. True only when the answer is yes,
	 * no other choice was asked for since, the choice can still be picked, and the form takes
	 * changes. The caller changes the visibility, at once, if it still wants to.
	 */
	async function askVisibility(next: Visibility): Promise<boolean> {
		const mine = ++asked;
		const can = () => mine === asked && canPick(next) && !saving;
		if (!can()) return false;
		if (confirmVisibility && !(await confirmVisibility(next))) return false;
		return can();
	}
	/** Choices on the switch the page is still asked about. */
	let confirming = $state(0);
	async function chooseVisibility(next: Visibility) {
		const from = form.values.visibility;
		if (next === from) return;
		confirming++;
		try {
			// The page may have set the visibility itself while it was asking.
			if ((await askVisibility(next)) && form.values.visibility === from) setVisibility(next);
		} finally {
			confirming--;
		}
	}
	let submitting = $state(false);
	let deleting = $state(false);
	let error: string | null = $state(null);
	let titleEditor = $state<Editor | null>(null);
	let showRecurringModal = $state(false);

	/** Where the cover the event already has loads from; null when the page leaves it out. */
	let existingCover = $derived.by(() => {
		const media = getEventThumbnail(eventData?.media);
		return (media?.content && mediaUrl({ did: actorDid, blob: media.content })) || null;
	});

	// Only a changed start moves the end. Watching the end as well would overwrite intermediate
	// keystrokes (e.g. entering 6 before switching to PM).
	function changeStart(startsAt: string) {
		edit({ startsAt, endsAt: endAfterStart(startsAt, form.values.endsAt) });
	}

	/** The location dialog's one way in: the host chose an address, or took it away. */
	function commitLocation(location: EventLocation | null) {
		edit({ location });
	}

	// Local drafts, when the page names a key for them. A new event opened with imported values
	// keeps them as a whole, so its draft is taken against a blank form.
	const importing = untrack(() => !eventData && !!prefill);
	const blankValues = untrack(() =>
		newEventValues({ timezone: viewerTimezone, visibility, theme: initialTheme })
	);
	const drafts = eventDrafts(form, {
		key: untrack(() => (draftKey && viewer.isLoggedIn ? eventDraftStorageKey(draftKey) : null)),
		base: untrack(() => (eventData ? recordVersion(eventData) : null)),
		blank: blankValues,
		imported: importing,
		additionalData: untrack(() => (eventData ? undefined : prefill?.additionalData)),
		audience: () => form.values.visibility
	});
	const mountedKey = untrack(() => draftKey);
	// Another key is another draft: this editor stops touching drafts, and the page renders a new
	// editor for the new key.
	$effect(() => {
		if (draftKey !== mountedKey) untrack(() => drafts.detach());
	});
	/**
	 * With drafts on, the form takes no changes from a submit until the save and the page's
	 * `onSaved` are done, nor while the page is asked to confirm a restored draft's visibility.
	 * An edit made then could be lost when the page navigates away after the save, or replaced
	 * by the draft. Without drafts the form stays open while it saves, as before: the save is of
	 * a snapshot either way.
	 */
	let saving = $derived(drafts.enabled && (submitting || deleting));
	let locked = $derived(saving || drafts.answering);
	/**
	 * Applies a change from a dialog, a popover or an answer that arrives later, unless the form
	 * is locked. Those live outside the form's element, so `inert` does not reach them.
	 */
	function edit(patch: Partial<EventFormValues>) {
		if (!locked) form.apply(patch);
	}
	/** The form has loaded and drafts follow it. */
	let tracking = $state(false);
	$effect(() => {
		$state.snapshot(form.values);
		void drafts.offer;
		void drafts.readd;
		if (tracking) untrack(() => drafts.sync());
	});
	/** The form has changes that are not stored and an offered draft would replace. */
	let offerReplaces = $derived(
		!!drafts.offer && form.changed.some((field) => field !== 'visibility')
	);
	let offerLabel = $derived.by(() => {
		const audience = drafts.offer?.audience;
		if (!audience) return '';
		return (
			switchOptions.find((option) => option.value === audience)?.label ??
			VISIBILITY_LABELS[audience]
		);
	});
	/** The offered draft's visibility is one the host can pick on the switch. */
	let offerRestorable = $derived(canPick(drafts.offer?.audience));
	const draftAction =
		'cursor-pointer rounded-sm font-medium text-accent-700 underline underline-offset-2 dark:text-accent-300';

	/**
	 * A new event's form as it opens without a prefill: what an import is an edit over. Set on
	 * mount; null for an existing event.
	 */
	let pristine: EventFormValues | null = null;
	/** The editor is mounted and not yet destroyed. */
	let alive = false;
	/** An import replaced the form; its extras are then the ones saved, also without drafts. */
	let replacedByImport = false;

	onMount(() => {
		// The loaded values are what the form shows once it is ready: an existing event's record,
		// or a new event's values with the dates its pickers settled on while mounting. Either way
		// the editor shows, and saves, an end after the start.
		const shown = form.snapshot();
		const opened = eventData
			? recordToValues(eventData, { timezone: viewerTimezone, visibility })
			: { ...shown, endsAt: endAfterStart(shown.startsAt, shown.endsAt) };
		form.reset(opened);
		setVisibility(opened.visibility);
		if (!eventData) {
			const startsAt = defaultStart();
			pristine = importing
				? { ...blankValues, startsAt, endsAt: endAfterStart(startsAt, '') }
				: form.snapshot();
		}
		alive = true;
		drafts.open();
		titleEditor?.commands.focus();
		// Once anything the inputs adjust while mounting has settled.
		void tick().then(() => (tracking = true));
		return () => (alive = false);
	});

	/**
	 * What `importEvent` would do now, for a page that offers an import into this editor:
	 * - `'empty'`: the form is a new event's and holds no work; an import replaces nothing.
	 * - `'replace'`: an import replaces work: changes, an earlier import, or a restored or
	 *   offered draft. Ask the host first, then call `importEvent` with `allowReplace`.
	 * - `'blocked'`: no import can be applied now: the event exists or was saved, the editor is
	 *   not ready or no longer keeps its key's drafts, or a save, a delete or a question to the
	 *   page is on its way. Try again later, or not at all.
	 */
	export function getImportState(): 'empty' | 'replace' | 'blocked' {
		const state = importState();
		// The draft stored now is the one the page asks the host about.
		seenRev = state === 'blocked' ? null : drafts.storedRev();
		return state;
	}
	/**
	 * The stored draft as it was when the page last read `getImportState()`. An import replaces
	 * only a draft the page could have asked the host about.
	 */
	let seenRev: string | null = null;
	/** Bumped by each import, so the text editors start again without the old text's history. */
	let imports = $state(0);

	function importState(): 'empty' | 'replace' | 'blocked' {
		if (
			!alive ||
			!tracking ||
			!pristine ||
			eventData !== null ||
			!viewer.isLoggedIn ||
			submitting ||
			deleting ||
			showDeleteConfirm ||
			confirming > 0 ||
			drafts.answering ||
			drafts.detached ||
			drafts.hasSaved
		)
			return 'blocked';
		return drafts.holdsWork ? 'replace' : 'empty';
	}

	/**
	 * Replaces this new event's form with `prefill`, all of it: fields the prefill leaves out
	 * get a new event's values, and its `additionalData` replaces any earlier extras. The
	 * visibility stays as it is. The import is an edit of a blank new event, stored at once as
	 * the draft when drafts are on. Checks `getImportState()` again first: true when the import
	 * was applied; false, with nothing changed, when it is `'blocked'`, `'replace'` and
	 * `allowReplace` is false, or the prefill holds a date or timezone that can't be read.
	 */
	export function importEvent(next: EventEditorPrefill, allowReplace = false): boolean {
		const state = importState();
		if (state === 'blocked' || (state === 'replace' && !allowReplace) || !pristine) return false;
		// A draft stored since the page last asked, by another tab, is not replaced unseen.
		const foreign = drafts.foreignRev();
		if (foreign !== null && foreign !== seenRev) return false;
		const kept = form.values.visibility;
		let values: EventFormValues;
		try {
			values = importedValues(next, {
				timezone: viewerTimezone,
				visibility: kept,
				theme: initialTheme,
				dates: pristine
			});
		} catch (e) {
			// A date or timezone the editor can't read: nothing changes.
			console.error('Could not import event:', e);
			return false;
		}
		const reference = { ...pristine, visibility: kept };
		const extras = next.additionalData ? { ...next.additionalData } : undefined;
		const explicitWhen = !!(next.startsAt || next.endsAt || next.timezone);
		// Stored first, in one write over the draft before it; refused, nothing changes.
		if (!drafts.replace(values, reference, extras, explicitWhen)) return false;
		form.rebase(reference);
		form.apply(values);
		error = null;
		replacedByImport = true;
		seenRev = null;
		imports++;
		return true;
	}

	let hostName = $derived(viewer.displayName || viewer.handle || viewer.did || '');
	let thumbnailDateStr = $derived(coverDate(form.values.startsAt));
	let incomplete = $derived(
		!form.values.name.trim() || !form.values.startsAt || !form.values.endsAt
	);

	/**
	 * With drafts on, the complete record the last save wrote, as a flat record with the identity
	 * of the `eventData` it was submitted over, and that `eventData`. A save replaces the whole
	 * record, so while the page still passes that same `eventData`, the next save is over this
	 * record instead, never over a mix of the two. Once the page passes other `eventData`, that is
	 * newer and is used as it is.
	 */
	let written: { over: FlatEventRecord; record: FlatEventRecord } | null = null;

	async function handleSubmit() {
		if (submitting || deleting) return;
		// One snapshot of the form, and of the props that say where it goes. The save reads nothing
		// else, so an edit made while it runs is not saved by it.
		const values = form.snapshot();
		const loaded = form.loaded;
		const target = adapter;
		// The record the save is over, taken now: props that change while it runs are not this save's.
		const submitted = eventData;
		const creating = submitted === null;
		const current = submitted && written?.over === submitted ? written.record : submitted;
		const writeVisibility = showVisibility;

		error =
			invalidReason(values) ??
			(!viewer.isLoggedIn || !viewer.did ? 'You must be logged in.' : null) ??
			// A choice the host can't pick can still be the current one, such as the default Public.
			(writeVisibility ? unavailableReason(values.visibility) : null) ??
			null;
		if (error) return;

		submitting = true;
		if (drafts.enabled) showRecurringModal = false;
		try {
			const result = await saveEvent(values, {
				loaded,
				eventData: current,
				rkey,
				adapter: target,
				images,
				writeVisibility,
				// Without drafts, a new event's extras are the prefill's as the page passes it now.
				additionalData: creating
					? drafts.enabled || replacedByImport
						? drafts.additionalData
						: prefill?.additionalData
					: undefined
			});
			if (drafts.enabled && submitted)
				written = {
					over: submitted,
					record: {
						...result.record,
						did: submitted.did,
						rkey: submitted.rkey,
						uri: result.uri
					} as FlatEventRecord
				};
			drafts.saved(values, creating ? null : recordVersion(result.record));
			await target.notifyUpdate?.(result.uri);
			// `onSaved` is synchronous. A page that navigates from it with a client-side router only
			// starts the navigation there, and the form takes edits again once it returns, while the
			// navigation may still be under way. With drafts on, those edits are stored; the page
			// can also await its navigation in `notifyUpdate` or hide the editor itself.
			target.onSaved({ uri: result.uri, rkey, isNew: creating });
		} catch (e) {
			console.error(`Failed to ${creating ? 'create' : 'save'} event:`, e);
			// One line and not too long. A blank reason would show nothing, so it gets the editor's own line.
			const reason = isEventSaveError(e) ? e.message.replace(/\s+/g, ' ').trim() : '';
			error =
				e instanceof LocationValidationError
					? e.message
					: reason.length > 300
						? `${reason.slice(0, 299).trimEnd()}…`
						: reason || `Failed to ${creating ? 'create' : 'save'} event. Please try again.`;
		} finally {
			submitting = false;
		}
	}

	let showDeleteConfirm = $state(false);

	async function handleDelete() {
		if (submitting || deleting) return;
		deleting = true;
		try {
			await adapter.deleteRecord({
				collection: 'community.lexicon.calendar.event',
				rkey
			});
			drafts.deleted();
			const eventUri =
				eventData?.uri || `at://${viewer.did}/community.lexicon.calendar.event/${rkey}`;
			await adapter.notifyUpdate?.(eventUri);
			adapter.onDeleted?.();
		} catch (e) {
			console.error('Failed to delete event:', e);
			error = 'Failed to delete event. Please try again.';
		} finally {
			deleting = false;
			showDeleteConfirm = false;
		}
	}
</script>

<svelte:window
	onbeforeunload={(event) => {
		if (!viewer.isLoggedIn || !drafts.unprotected) return;
		event.preventDefault();
		event.returnValue = '';
	}}
/>

<ThemeApply accentColor={form.values.theme.accentColor} baseColor={form.values.theme.baseColor} />
<div class="motion-reduce:hidden"><ThemeBackground theme={form.values.theme} /></div>

<div class={headerAction && viewer.isLoggedIn ? 'px-6 pt-4 pb-12' : 'px-6 py-12'}>
	<div class="mx-auto max-w-3xl">
		{#if !viewer.isLoggedIn}
			<div
				class="rounded-2xl border border-base-200 bg-base-100 p-8 text-center dark:border-base-800 dark:bg-base-900/50"
			>
				<p class="mb-4 text-base-600 dark:text-base-400">
					Log in to {isNew ? 'create an event' : 'edit this event'}.
				</p>
				<Button onclick={() => adapter.requestLogin()}>Log in</Button>
			</div>
		{:else}
			<form
				inert={locked}
				aria-busy={locked}
				onsubmit={(e) => {
					e.preventDefault();
					handleSubmit();
				}}
			>
				{#if headerAction || drafts.offer || drafts.notice || drafts.readd}
					<div class={headerAction ? 'mb-4 flex items-center gap-3' : 'mb-6'}>
						{#if drafts.offer}
							<p role="status" class="min-w-0 text-sm text-base-600 dark:text-base-400">
								Unsaved changes found, set to {offerLabel}.
								{#if offerRestorable}
									{#if offerReplaces}<strong class="font-medium text-base-900 dark:text-base-100"
											>Restore replaces your current changes.</strong
										>{/if}
									<button
										type="button"
										class={draftAction}
										disabled={drafts.answering}
										onclick={() => drafts.restoreOffer(askVisibility, setVisibility)}
										>Restore</button
									>
								{/if}
								<button type="button" class={draftAction} onclick={() => drafts.discardOffer()}
									>Discard</button
								>
							</p>
						{:else if drafts.notice || drafts.readd}
							<p role="status" class="min-w-0 text-sm text-base-600 dark:text-base-400">
								Unsaved changes restored.
								{#if drafts.notice?.stale}The event has changed since.{/if}
								{#if drafts.readd}Add the cover image again.{/if}
								<button type="button" class={draftAction} onclick={() => drafts.discard()}
									>Discard</button
								>
							</p>
						{/if}
						{#if headerAction}
							<div class="ml-auto shrink-0">{@render headerAction()}</div>
						{/if}
					</div>
				{/if}
				<!-- Two-column layout mirroring detail page -->
				<div
					class="grid grid-cols-1 gap-8 md:grid-cols-[14rem_1fr] md:gap-x-10 md:gap-y-6 lg:grid-cols-[16rem_1fr]"
				>
					{#if images}
						<ThumbnailSection
							{rkey}
							name={form.values.name}
							dateStr={thumbnailDateStr}
							accent={form.values.theme.accentColor}
							cover={form.values.cover}
							existingPreview={existingCover}
							onchange={(cover) => edit({ cover })}
						/>
					{/if}

					<!-- Right column: event details -->
					<div class="order-2 min-w-0 md:order-0 md:col-start-2 md:row-span-5 md:row-start-1">
						<!-- Name -->
						<div class="mb-2 min-h-14">
							{#key imports}<InlineEditor
									bind:value={() => form.values.name, (name) => edit({ name })}
									bind:editor={titleEditor}
									label="Event name"
									singleLine
									placeholder="Event name"
									class="w-full text-3xl leading-tight font-semibold tracking-tight text-base-900 placeholder:text-base-500 focus-within:outline-none focus:outline-none sm:text-4xl dark:text-base-50 dark:placeholder:text-base-500"
								/>{/key}
						</div>

						<!-- Mode toggle -->
						<div class="mb-3">
							<ToggleGroup
								type="single"
								bind:value={
									() => form.values.mode,
									(val) => {
										if (val) edit({ mode: val as EventMode });
									}
								}
								class="w-fit"
								size="xs"
							>
								<ToggleGroupItem value="inperson">In Person</ToggleGroupItem>
								<ToggleGroupItem value="virtual">Virtual</ToggleGroupItem>
								<ToggleGroupItem value="hybrid">Hybrid</ToggleGroupItem>
							</ToggleGroup>
						</div>

						<!-- Visibility toggle -->
						{#if showVisibility}
							<div class="mb-8">
								<ToggleGroup
									type="single"
									bind:value={
										() => form.values.visibility,
										(val) => {
											if (val) void chooseVisibility(val as Visibility);
										}
									}
									class="w-fit"
									size="xs"
								>
									{#each switchOptions as option (option.value)}
										<ToggleGroupItem
											value={option.value}
											disabled={!!option.unavailable}
											aria-describedby={option.unavailable
												? `${uid}-unavailable-${unavailableReasons.indexOf(option.unavailable)}`
												: undefined}
										>
											{option.label}
										</ToggleGroupItem>
									{/each}
								</ToggleGroup>
								<div class="mt-1.5 text-xs text-base-600 dark:text-base-400">
									{visibilityDescription}
								</div>
								{#each unavailableReasons as reason, i (reason)}
									<p
										id={`${uid}-unavailable-${i}`}
										class="mt-1 text-xs text-base-600 dark:text-base-400"
									>
										{reason}
									</p>
								{/each}
							</div>
						{/if}

						<!-- Date row -->
						<div class="mb-5 grid min-w-0 gap-2">
							<div class="flex min-w-0 items-center gap-2">
								<span class="w-9 shrink-0 text-sm text-base-600 dark:text-base-400">Start</span>
								<DateTimePicker
									bind:value={() => form.values.startsAt, changeStart}
									label="Start"
									required
								/>
							</div>
							<div class="flex min-w-0 items-center gap-2">
								<span class="w-9 shrink-0 text-sm text-base-600 dark:text-base-400">End</span>
								<DateTimePicker
									bind:value={() => form.values.endsAt, (endsAt) => edit({ endsAt })}
									label="End"
									minValue={form.values.startsAt}
									referenceTime={form.values.startsAt}
								/>
							</div>
							<div class="min-w-0 pl-11">
								<TimezonePicker
									bind:value={() => form.values.timezone, (timezone) => edit({ timezone })}
								/>
							</div>
						</div>

						<LocationSection location={form.values.location} oncommit={commitLocation} />

						<!-- About Event -->
						<div class="mt-8 mb-8">
							<p
								class="mb-3 text-xs font-semibold tracking-wider text-base-600 uppercase dark:text-base-400"
							>
								About
							</p>
							{#key imports}<RichTextEditor
									label="Event description"
									bind:value={() => form.values.description, (description) => edit({ description })}
									markdown
									embeds={descriptionEmbeds}
									socialClient={viewer.preferredSocialClient}
									placeholder="What's this event about? @mentions, #hashtags and links will be detected automatically."
									class="min-h-24 leading-relaxed text-base-700 focus-within:outline-none dark:text-base-300"
								/>{/key}
						</div>

						{#if error}
							<p role="alert" class="mb-4 text-sm wrap-break-word text-red-600 dark:text-red-400">
								{error}
							</p>
						{/if}

						<Button type="submit" disabled={submitting || incomplete}>
							{submitting
								? isNew
									? 'Publishing...'
									: 'Saving...'
								: isNew
									? 'Publish Event'
									: 'Save Changes'}
						</Button>
						{#if !isNew && adapter.features.recurring}
							<Button
								type="button"
								variant="secondary"
								disabled={submitting || incomplete}
								onclick={() => (showRecurringModal = true)}
							>
								Add recurring events
							</Button>
						{/if}
					</div>

					<!-- Hosted By -->
					<div class="order-3 md:order-0 md:col-start-1">
						<p
							class="mb-3 text-xs font-semibold tracking-wider text-base-600 uppercase dark:text-base-400"
						>
							Hosted By
						</p>
						<div class="flex items-center gap-2.5">
							<Avatar src={viewer.avatar} name={hostName} class="size-8 shrink-0" />
							<span class="truncate text-sm font-medium text-base-900 dark:text-base-100">
								{hostName}
							</span>
						</div>
					</div>

					<div class="order-4 space-y-6 md:order-0 md:col-start-1">
						<LinksSection
							bind:links={() => form.values.links, (links) => edit({ links })}
							{adapter}
							{viewer}
						/>
						{@render eventPage?.()}
						<ThemeSection bind:theme={() => form.values.theme, (theme) => edit({ theme })} />
					</div>
				</div>

				{#if !isNew && adapter.features.delete}
					<div class="mt-12 border-t border-base-200 pt-8 dark:border-base-800">
						{#if showDeleteConfirm}
							<div class="flex items-center gap-3">
								<p class="text-sm text-red-600 dark:text-red-400">
									Are you sure? This cannot be undone.
								</p>
								<Button
									variant="secondary"
									size="sm"
									onclick={() => (showDeleteConfirm = false)}
									disabled={deleting}
								>
									Cancel
								</Button>
								<Button
									size="sm"
									onclick={handleDelete}
									disabled={deleting}
									variant="primary"
									class="red"
								>
									{deleting ? 'Deleting...' : 'Delete'}
								</Button>
							</div>
						{:else}
							<Button variant="primary" class="red" onclick={() => (showDeleteConfirm = true)}
								>Delete event</Button
							>
						{/if}
					</div>
				{/if}
			</form>
		{/if}
	</div>
</div>

<RecurringModal
	bind:open={showRecurringModal}
	{rkey}
	{eventData}
	{isNew}
	name={form.values.name}
	startsAt={form.values.startsAt}
	endsAt={form.values.endsAt}
	mode={form.values.mode}
	timezone={form.values.timezone}
	description={form.values.description}
	links={form.values.links}
	location={form.values.location}
	{thumbnailDateStr}
	thumbnailFile={form.values.cover.kind === 'file' ? form.values.cover.file : null}
	thumbnailChanged={isNew || form.changed.includes('cover')}
	selectedPreset={coverPreset(form.values.cover, hashSeed(rkey))}
	{adapter}
	{viewer}
	accent={form.values.theme.accentColor}
	showInDiscovery={showVisibility
		? form.values.visibility === 'public'
		: eventData?.preferences?.showInDiscovery}
/>
