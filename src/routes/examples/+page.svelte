<script lang="ts">
	import DocumentTheme from '../../playground/DocumentTheme.svelte';
	import { asset, resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		AccountMenu,
		Button,
		Checkbox,
		Icon,
		IconButton,
		InlineEditor,
		Input,
		Label,
		Modal,
		NestedComments,
		Popover,
		PostComposer,
		PostContent,
		RichText,
		RichTextEditor,
		createActorSearch,
		configureActorSearch,
		actorSearchProviders,
		Select,
		Subheading,
		Surface,
		ToggleGroup,
		ToggleGroupItem,
		accentColors,
		baseColors,
		cn,
		blueskyGifSearch,
		type ComposerContent
	} from '#lib';
	import { ArrowLeft, Moon, Sun, Link, ArrowRight, X } from '@sketchyicons/svelte';
	import MediaExamples from '../../playground/components/MediaExamples.svelte';
	import { parseRichText } from '#lib/richtext.js';
	import { parseArticleText } from '#lib/articles-data.js';
	import type { LinkTargets } from '#lib';
	import PageChip from '../../playground/components/PageChip.svelte';
	import coastAsset from '../../playground/assets/coast.webp';
	import forestAsset from '../../playground/assets/forest.webp';
	import {
		attachment,
		comments,
		initialDraft,
		initialTitle,
		postFromDoc,
		sampleDoc,
		searchActors
	} from '../../playground/components/examples.js';

	const richText = parseRichText(
		'## Schedule\n\nDoors open ~7pm. Hosted by **@alice.bsky.social** with #smallweb friends.\nBring a laptop, or `ssh` in remotely.\n\n1. Lightning talks\n2. ~~Pizza~~ Tacos\n3. Hacking until late\n\n> Everyone is welcome.\n\nTickets at https://example.com or [the RSVP page](https://atmo.rsvp). <b>Raw HTML</b> stays text.',
		{ markdown: true, detectLinks: true }
	);
	let base = $state<string>('zinc'),
		accent = $state<string>('pink'),
		dark = $state(true);
	let popoverOpen = $state(false),
		nestedOpen = $state(false),
		modalOpen = $state(false);
	let description = $state(
		'## A small gathering\n\nBring **snacks**, a *friend* and your #atmosphere stories.\n\nhttps://www.youtube.com/watch?v=M7lc1UVf-VE'
	);
	// Links to an app's own pages, stored as their Spaces record URI.
	const pageLinks: LinkTargets = {
		match: (url) => url.startsWith('at:space/'),
		href: (url) => `#page-${url.split('/')[3]}`,
		component: PageChip
	};
	const pageUri = (key: string) =>
		`at:space/did:plc:example/works.atmo.notes.page/${key}/did:plc:example/works.atmo.notes.document/self`;
	let note = $state(
		`See the [project plan](${pageUri('plan')}) before Friday.\n\n\`\`\`ts\nexport function greet(name: string): string {\n\treturn \`Hello, \${name}!\`; // a template\n}\n\`\`\``
	);
	const noteContent = $derived(parseArticleText(note, null, pageLinks));
	// The real public typeahead, so mentions can be tried with actual accounts.
	const searchBluesky = createActorSearch();
	let typeahead = $state<keyof typeof actorSearchProviders>('bluesky');
	$effect(() => configureActorSearch(actorSearchProviders[typeahead]));
	let title = $state(initialTitle),
		disabled = $state(false);
	let linkTitle = $state(initialTitle),
		draftLinkTitle = $state(initialTitle);
	let kind = $state('link'),
		videoUnavailable = $state(false);
	let post = $state(postFromDoc(sampleDoc));
	let signedIn = $state(true);
	let status = $state('Local examples. Nothing is published.');
	const limit = 100;
	const coast = $derived(new URL(coastAsset, page.url.origin).href);
	const forest = $derived(new URL(forestAsset, page.url.origin).href);
	const playlist = $derived(new URL(asset('playground/video/sample.m3u8'), page.url.href).href);
	const preview = $derived({
		...post,
		embeds: attachment(kind, {
			coast,
			forest,
			playlist,
			title: linkTitle,
			unavailable: videoUnavailable
		})
	});
	$effect(() => {
		if (popoverOpen) draftLinkTitle = linkTitle;
	});
	$effect(() => {
		if (!modalOpen) nestedOpen = false;
	});
	function saveDetails(event: SubmitEvent) {
		event.preventDefault();
		linkTitle = draftLinkTitle.trim() || 'Untitled link';
		popoverOpen = false;
		status = 'Link title updated in the post preview.';
	}
	async function previewPost({ posts }: ComposerContent) {
		post = { ...post, text: posts[0].text, facets: posts[0].facets };
		status = 'Draft copied to the post preview. Nothing was published.';
	}
</script>

<DocumentTheme {dark} />

<svelte:head
	><title>Examples · Atmo Kit</title><meta
		name="description"
		content="Interactive examples for Atmo Kit’s editors, popovers, segmented controls, and post components."
	/></svelte:head
>
<div
	class={cn('atmo min-h-dvh', base, accent, dark ? 'dark' : 'light')}
	data-testid="components-playground"
>
	<a
		href="#main"
		class="fixed top-3 left-4 z-80 -translate-y-24 rounded-ui bg-accent-400 px-4 py-2 text-base-950 focus:translate-y-0"
		>Skip to content</a
	>
	<header
		class="border-b border-base-300 dark:border-[color-mix(in_srgb,var(--base-800)_80%,var(--base-950))]"
	>
		<div
			class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-5 px-5 py-5 sm:px-8"
		>
			<div class="flex flex-wrap items-center gap-4">
				<h1 class="text-lg font-medium tracking-tight">
					atmo kit<span class="ml-2 font-normal text-base-600 dark:text-base-400">/ examples</span>
				</h1>
				<Button href={resolve('/components')} variant="link" size="sm"
					><Icon img={ArrowLeft} size={15} />Components</Button
				>
				<Button href={resolve('/legal')} variant="link" size="sm">Legal pages</Button>
			</div>
			<div class="flex items-center gap-3">
				<Select
					aria-label="Base color"
					bind:value={base}
					class="min-h-9 w-26 py-1.5 text-xs sm:text-xs"
					>{#each baseColors as color (color)}<option value={color}>{color}</option>{/each}</Select
				><Select
					aria-label="Accent color"
					bind:value={accent}
					class="min-h-9 w-26 py-1.5 text-xs sm:text-xs"
					>{#each accentColors as color (color)}<option value={color}>{color}</option
						>{/each}</Select
				><IconButton
					label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
					onclick={() => (dark = !dark)}><Icon img={dark ? Sun : Moon} size={20} /></IconButton
				>
			</div>
		</div>
	</header>
	<main
		id="main"
		class="mx-auto grid max-w-6xl items-start gap-12 px-5 py-9 sm:px-8 sm:py-11 lg:grid-cols-2 lg:gap-16"
	>
		<div class="min-w-0 space-y-11">
			<section aria-labelledby="account-heading">
				<Subheading id="account-heading" class="mb-5">Account menu</Subheading>
				{#if signedIn}
					<AccountMenu
						name="Florian"
						handle="flo-bit.dev"
						onprofile={() => (status = 'Go to profile selected.')}
						onsignout={() => {
							signedIn = false;
							status = 'Signed out locally.';
						}}
					/>
				{:else}
					<Button variant="ghost" onclick={() => (signedIn = true)}>Sign in</Button>
				{/if}
			</section>
			<MediaExamples />
			<section aria-labelledby="popover-heading">
				<Subheading id="popover-heading" class="mb-5">Popover</Subheading>
				<div class="flex flex-wrap items-center gap-3">
					<Popover bind:open={popoverOpen} align="start" aria-label="Link details" class="w-80">
						{#snippet trigger({ props })}<Button {...props} variant="secondary"
								><Icon img={Link} size={17} />Edit link details</Button
							>{/snippet}
						<form onsubmit={saveDetails} class="grid gap-4">
							<div class="flex items-center justify-between gap-3">
								<h2 class="text-sm font-medium">Link details</h2>
								<IconButton
									label="Close link details"
									size="sm"
									onclick={() => (popoverOpen = false)}><Icon img={X} size={17} /></IconButton
								>
							</div>
							<div class="space-y-2">
								<Label for="link-title">Link title</Label><Input
									id="link-title"
									bind:value={draftLinkTitle}
									maxlength={100}
									required
								/>
							</div>
							<Button type="submit">Save details</Button>
						</form>
					</Popover>
					<Button variant="ghost" onclick={() => (modalOpen = true)}
						>Inside a dialog<Icon img={ArrowRight} size={15} /></Button
					>
				</div>
			</section>
			<section aria-labelledby="editor-heading">
				<Subheading id="editor-heading" class="mb-5">Inline editor</Subheading><InlineEditor
					label="Draft title"
					bind:value={title}
					singleLine
					{disabled}
					class="text-xl leading-snug font-medium"
				/>
				<div class="mt-5 flex flex-wrap items-center gap-4">
					<Label class="flex items-center gap-2.5 text-xs"
						><Checkbox bind:checked={disabled} />Disable editing</Label
					><Button variant="ghost" size="sm" onclick={() => (title = initialTitle)}
						>Reset title</Button
					>
				</div>
				<p class="mt-3 text-xs leading-relaxed text-base-600 dark:text-base-400">
					Single line. Paste, undo, and controlled updates work here.
				</p>
			</section>
			<section aria-labelledby="composer-heading">
				<Subheading id="composer-heading" class="mb-5">Post composer</Subheading><Surface
					class="overflow-hidden p-0"
				>
					<PostComposer
						text={initialDraft}
						author={{ name: 'Mika Chen' }}
						{searchActors}
						searchGifs={blueskyGifSearch}
						gifCredit="Powered by KLIPY"
						limits={{ length: limit }}
						onsubmit={previewPost}
					/>
				</Surface>
				<p class="mt-3 text-xs text-base-600 dark:text-base-400">
					Type @mika to add a mention. Posting only updates the preview.
				</p>
				<details class="mt-4 text-xs text-base-600 dark:text-base-400">
					<summary
						class="w-fit cursor-pointer rounded py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-700 dark:focus-visible:outline-accent-300"
						>Serialized post</summary
					>
					<pre
						class="mt-3 overflow-x-auto text-[11px] leading-relaxed break-all whitespace-pre-wrap"
						data-testid="serialized-post">{JSON.stringify(
							{ text: post.text, facets: post.facets },
							null,
							2
						)}</pre>
				</details>
			</section>
			<p
				role="status"
				data-testid="component-status"
				class="text-xs leading-relaxed text-base-600 dark:text-base-400"
			>
				{status}
			</p>
		</div>
		<div class="min-w-0 space-y-11">
			<section aria-labelledby="post-heading">
				<Subheading id="post-heading" class="mb-5">Post content</Subheading>
				<div class="mb-5 space-y-3">
					<ToggleGroup aria-label="Post attachment" bind:value={kind} class="max-w-full"
						><ToggleGroupItem value="none">None</ToggleGroupItem><ToggleGroupItem value="photos"
							>Photos</ToggleGroupItem
						><ToggleGroupItem value="link">Link</ToggleGroupItem><ToggleGroupItem value="quote"
							>Quote</ToggleGroupItem
						><ToggleGroupItem value="youtube">YouTube</ToggleGroupItem><ToggleGroupItem
							value="klipy">Klipy</ToggleGroupItem
						><ToggleGroupItem value="video">Video</ToggleGroupItem><ToggleGroupItem
							value="poll"
							disabled>Poll</ToggleGroupItem
						></ToggleGroup
					>{#if kind === 'video'}<Label class="flex items-center gap-2.5 text-xs"
							><Checkbox bind:checked={videoUnavailable} />Unavailable video source</Label
						>{/if}
				</div>
				<div data-testid="post-preview"><PostContent post={preview} /></div>
			</section>
			<section aria-labelledby="richtext-heading">
				<Subheading id="richtext-heading" class="mb-5">Rich text</Subheading>
				<RichText content={richText} headingOffset={1} class="text-sm" />
			</section>
			<section aria-labelledby="richtext-editor-heading">
				<Subheading id="richtext-editor-heading" class="mb-5">Rich text editor</Subheading>
				<RichTextEditor
					label="Description"
					placeholder="Write something, or paste a link…"
					bind:value={description}
					markdown
					embeds
					searchActors={searchBluesky}
					class="text-sm"
				/>
				<ToggleGroup aria-label="Mention suggestions from" bind:value={typeahead} class="mt-5"
					><ToggleGroupItem value="bluesky">Bluesky</ToggleGroupItem><ToggleGroupItem value="waow"
						>typeahead.waow.tech</ToggleGroupItem
					></ToggleGroup
				>
				<pre
					data-testid="description-markdown"
					class="mt-5 overflow-x-auto rounded-ui border border-base-300 p-3 font-mono text-xs whitespace-pre-wrap text-base-600 dark:border-base-800 dark:text-base-400">{description}</pre>
			</section>
			<section aria-labelledby="article-text-heading">
				<Subheading id="article-text-heading" class="mb-5">Code and page links</Subheading>
				<RichTextEditor
					label="Note"
					bind:value={note}
					markdown="article"
					menus
					linkTargets={pageLinks}
					class="text-sm"
				/>
				<RichText content={noteContent} linkTargets={pageLinks} class="mt-5 text-sm" />
			</section>
			<section aria-labelledby="comments-heading">
				<Subheading id="comments-heading" class="mb-5">Nested comments</Subheading><NestedComments
					{comments}
				/>
			</section>
		</div>
	</main>
	<Modal
		bind:open={modalOpen}
		title="Popover inside a dialog"
		description="Escape closes the popover first, then the dialog."
	>
		<Popover bind:open={nestedOpen} align="start" aria-label="Nested post options" class="w-72">
			{#snippet trigger({ props })}<Button {...props} variant="secondary">Post options</Button
				>{/snippet}
			<div class="space-y-4">
				<h3 class="text-sm font-medium">Post options</h3>
				<Label class="flex items-center gap-3 text-xs"><Checkbox />Notify me about replies</Label
				><Button variant="secondary" size="sm" onclick={() => (nestedOpen = false)}>Done</Button>
			</div>
		</Popover>
	</Modal>
</div>
