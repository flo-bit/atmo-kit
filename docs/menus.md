# Menus and emoji

`Menu` and `EmojiPicker` are exported from `@atmo-dev/kit`. `Menu` opens from a
button and portals its content, so it works inside dialogs and scoped themes.
`EmojiPicker` is an inline panel: put it in a `Popover`, or anywhere on the page.

## Menu

A list of actions or links behind a trigger. The trigger is a snippet, as with
`Popover`: spread `props` on your button.

```svelte
<script lang="ts">
	import { Icon, IconButton, Menu, MenuItem, MenuSeparator } from '@atmo-dev/kit';
	import { Ellipsis, EyeOff, Pencil, Trash2 } from '@sketchyicons/svelte';
</script>

<Menu label="Post actions" align="end">
	{#snippet trigger({ props })}
		<IconButton {...props} label="More" size="sm"><Icon img={Ellipsis} size={17} /></IconButton>
	{/snippet}
	<MenuItem icon={Pencil} onselect={edit}>Edit</MenuItem>
	<MenuItem icon={EyeOff} onselect={hide} disabled={!canHide}>Hide</MenuItem>
	<MenuItem href={`/p/${id}`}>Open</MenuItem>
	<MenuSeparator />
	<MenuItem icon={Trash2} destructive onselect={remove}>Delete</MenuItem>
</Menu>
```

- `Menu`: `trigger`, `label` (the accessible name), `open` (bindable), and the
  placement props of `Popover` (`side`, `align`, `sideOffset`). `class` styles the
  panel; it is `min-w-44` by default.
- `MenuItem`: `onselect` for an action, `href` (with `target`, `rel`) for a link (`onselect` still runs),
  `icon`, `destructive`, `disabled`, and `textValue` for typeahead when the content
  is more than plain text. Its children are the label, or a richer row such as an
  avatar and a name.
- `MenuSeparator`: a line between groups.

The menu has `role="menu"` and `menuitem`s. Arrow keys, Home and End move between
items, letters jump by label, Enter or Space chooses, Escape closes. It closes after
a choice and returns focus to the trigger. There are no submenus, checkbox or radio
items. `AccountMenu` and the joined/requested menu of `GroupJoinButton` use it.

## Emoji picker

`EmojiPicker` searches and picks one emoji. It wraps
[`emoji-picker-element`](https://github.com/nolanlawson/emoji-picker-element),
which is fetched the first time a picker is shown; its emoji data comes from the
jsDelivr CDN and is cached in IndexedDB. Kit styles the element's shadow DOM, so
it pins the exact version. A Content Security Policy needs
`connect-src https://cdn.jsdelivr.net`.

Put it in a `Popover` without padding to pick a reaction:

```svelte
<script lang="ts">
	import { EmojiPicker, Icon, IconButton, Popover } from '@atmo-dev/kit';
	import { SmilePlus } from '@sketchyicons/svelte';
	let open = $state(false);
</script>

<Popover bind:open aria-label="Pick an emoji" align="end" class="overflow-hidden p-0">
	{#snippet trigger({ props })}
		<IconButton {...props} label="React" size="sm"><Icon img={SmilePlus} size={17} /></IconButton>
	{/snippet}
	<EmojiPicker
		onselect={(emoji) => {
			open = false;
			react(emoji);
		}}
	/>
</Popover>
```

`onselect` receives the emoji with the viewer's chosen skin tone. The picker is
21rem by 23rem, narrower on small screens (`max-w-[calc(100vw-2rem)]`), and the same
size while it loads. Pass `class` to change the size. Tab goes from search to the
skin tone button, the grid, the recent emoji and the category row at the bottom;
arrow keys move within the grid and the row, Enter picks. If the picker cannot be
loaded, it says so. The post composer and Streamplace chat use the same picker.
