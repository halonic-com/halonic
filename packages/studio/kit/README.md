# @halonicjs/studio-kit

The Studio's design tokens: every colour, text style, size, radius, shadow and motion value, in one
file (`src/theme.css`), for light and dark mode, and the shared base components, which arrive one
by one. Each component has its own section below, in the order it arrived.

- **Layer:** studio
- **Owner:** noah
- **Public API:** `@halonicjs/studio-kit` (the tokens are CSS, imported from CSS; the components
  are named exports)

## Example

The app's entry CSS sets up Tailwind once and then imports the tokens. Plain CSS `@import` of the
package name resolves to `theme.css` through the `style` export condition. `theme.css` holds the
tokens and imports the rest itself, so the app imports one file: `theme-selection.css` (the
selection, row focus and high-contrast utilities), `theme-utilities.css` (the custom variants and
the other utilities) and `theme-safe-area.css` (the safe areas on a phone).

```css
/* apps/studio/src/app.css */
@import "tailwindcss";
@import "@halonicjs/studio-kit";

/* Required, not optional: the kit and the Studio packages reach the app through node_modules
   links, and Tailwind skips node_modules. The paths are relative to this file. */
@source "../../../packages/studio";
/* READMEs and AGENTS.md files mention classes too, including the "not allowed" examples below;
   without this line those would end up in the app's CSS. */
@source not "../../../packages/studio/**/*.md";
```

Then use the token classes in markup:

```html
<aside class="w-sidebar bg-surface-subtle text-body text-fg max-wide:hidden">
  <a class="flex h-control-md items-center gap-2 rounded-sm px-2 bg-halo-tint focus-ring-inset">
    Agents
  </a>
</aside>
```

`wide:` is the full layout (900px and wider) and `max-wide:` the compact one, where the sidebar
collapses.

Code that needs a value outside CSS (a canvas, a code editor theme) reads the CSS variable, such as
`var(--color-surface)`, never a copied hex value.

## Typeface

The kit ships Inter (the variable fonts of the official 4.1 release, upright and italic, SIL Open
Font License 1.1) in `src/fonts/`, with `@font-face` rules in `src/theme-font.css` under the family
name "Inter Variable", the first name in `--font-sans`. The theme doesn't import them: the desktop
Studio's entry CSS adds `@import "@halonicjs/studio-kit/fonts";` after the kit, and the app's
Vite build copies the two files into the bundle, so every computer shows Inter and nothing is
fetched over the network. The phone's connect page leaves them out, because of its size limit. Both files
are listed under `vendored` in `tooling/check/licences.json`, so the release notices credit them.

## Light and dark

Each colour is written once as `light-dark(light, dark)`, so there are no `dark:` classes. The
mode comes from `color-scheme`:

| On `<html>` | Mode |
| --- | --- |
| nothing | follows the system setting |
| `data-theme="light"` | always light (user override) |
| `data-theme="dark"` | always dark (user override) |

**Minimum webviews**, because `light-dark()` needs them: WebKit from Safari 17.5 (WebKitGTK 2.44 on
Linux), Chromium 123 (WebView2 on Windows, Android WebView) and Firefox 120. If that turns out too
strict for the Linux versions we support, the fallback is a `[data-theme="dark"]` block with the
dark values; that decision belongs to the first `apps/studio` pull request.

The same minimum holds for every script the Studio page loads, not only for CSS. The
`webview-apis` check (`pnpm check`) fails code the page loads that uses a newer web API, such as
`URL.parse`.

## What the tokens give you

| Token | Classes |
| --- | --- |
| `--color-*` | `bg-surface`, `border-border`, `text-fg-muted` |
| `--text-*` (size, line height and weight together) | `text-caption` … `text-display`, `text-code` |
| `--spacing` (a 4px grid) | `p-4` = 16px, `gap-2` = 8px |
| `--spacing-control-*`, `-titlebar`, `-statusbar`, others | `h-control-md`, `h-statusbar`, `w-sidebar` |
| `--radius-*`, `--shadow-*`, `--ease-*`, `--animate-spin` | `rounded-md`, `shadow-2`, `ease-enter` |
| the halo | `bg-halo-frame`, `-tint`, `-wash`, `-line` |
| the halo on a start screen | `bg-halo-spot`, `shadow-halo-glow` |
| a hovered window tab, over the frame | `bg-tab-hover` |
| the workflow canvas | `bg-canvas-grid` |
| the focus ring (keyboard focus only) | `focus-ring`, `focus-ring-inset` for list rows and for a Button at a scrolling box's edge (its `ring="inset"`) |
| a heading only code focuses (`tabindex="-1"`) | none: the theme rings it; never add `outline-none` |
| a selected row's mark | `selected-bar`, `selected-forced`; on a table row whose cells have the fills also `selected-forced-row`, with `selected-outline-under` and a `selected-outline-*` edge on each cell, as the List does |
| Windows high-contrast mode only | `text-forced-disabled` |
| `--breakpoint-wide` | `wide:`, `max-wide:` (compact) |
| `--duration-*`, `--layer-*` (plain variables) | `duration-(--duration-base)`, `z-(--layer-toast)` |

## The halo on a start screen

The desktop start screen and Welcome on a computer put one `aria-hidden` element with
`bg-halo-spot` behind their heading and box: the halo tints, fading out from the middle, so text on
it keeps 4.5:1. `shadow-halo-glow` is the app's one glow. Put it on a `rounded-composer` wrapper
round the composer, with the box's 26px corners, never on the box itself, whose focus look is a box
shadow too. It's a utility, not a `--shadow-*` token, so it can't turn up elsewhere. The halo comes from `--halo-blue` and
`--halo-violet`; the tints are `color-mix()` of those two, so all six halo utilities follow. The
four presets in `haloPresets`, each as its `--halo-blue` and `--halo-violet` hex, keep every text
colour at 4.5:1 on the spot and the frame.

## Agent pages: the orb, stacked cards and the canvas

`theme-agent-pages.css` holds plain variables, so Tailwind makes no classes from them:

| Variable | What it's for |
| --- | --- |
| `--character-1a` … `--character-5b` | The agent orb's five colour pairs (periwinkle, azure, rose, green, violet) |
| `--stack-gap` | How far the stack of cards sits in from the side panel's edges (16px) |
| `--stack-peek`, `--stack-inset` | Each stacked card behind sits 10px higher and 12px narrower on each side |
| `--stack-shade-1`, `--stack-shade-2` | The fill of the card one behind, and of the cards two or more behind |
| `--stack-scrim` | Over the view under a stack of full cards; lighter than a dialog's overlay |
| `--canvas-grid-dot` | The canvas's dots, only through `bg-canvas-grid` |

Only the orb reads the character colours: an agent's pair comes from its `character.colors`, or is
picked from its id. They're the same in light and dark and don't follow a frame colour preset. Each
orb edge (`b`) keeps 3:1 on every surface and both stack shades. Each step back in a stack is one
shade darker, and every text colour keeps 4.5:1 on both shades. Text never sits straight on the
canvas's dots: put it on a step card or a `surface-subtle` label plate.

The theme starts from `--*: initial`, so Tailwind's own palette and scales don't exist:
`bg-red-500`, `rounded-3xl`, `text-sm` and `shadow-lg` produce no CSS. Two things still compile and
are not allowed: arbitrary values (`p-[13px]`, `text-[#333]`) and numeric z-index classes
(`z-50`), which Tailwind doesn't take from the theme. Use `z-(--layer-*)` instead.

Write a class with a space after it when a `${…}` follows in a template: Tailwind reads
`leading-5.5${…}` as one word and leaves the class out (theme-classes.test.ts checks it).

## Motion, for now

Colour changes and short fades only. Nothing slides, scales or moves on its own, cards don't lift
with motion, and status dots stay still. The one exception is the busy spinner (`animate-spin`).
The curves and durations stay in the file for later.

The rail is the one place something scales (`kit.rail-button-motion`, decision HAL-20675): a
`RailButton`'s drawing grows to 110% under the pointer and shrinks to 90% when pressed, never on
the selected button and never under reduced motion. No other part scales on hover or press, and a
test holds that.

The rail's white dot is the shell's (`shell.rail-dot`); the theme holds its values
(`kit.rail-dot-tokens`): `--color-point-of-light` and `--shadow-point-of-light`, the curve
`--ease-dot`, the times `--duration-dot-lead` (360ms) and `--duration-dot-streak` (400ms), the
ring's `--color-rail-pulse`, `--ease-pulse-ring` and `--duration-dot-pulse-ring` (500ms), and
`--duration-rail-fade` (150ms) for reduced motion. The dot and the ring have the same colour in
light and dark. The dot lies on the selected drawing's fill, `--color-rail-glass`
(`kit.rail-glass-token`): the icons' deep blue glass, `#0a1630` in light and dark, while the
drawing's edge stays in the text colour (`shell.rail-dot-seat`).

A card that ended settles away (`kit.settle`, imported from `@halonicjs/studio-kit/settle`): `useSettling` keeps it in its
list while it shows its final state, one line from `finalState` ("Approved by Ada · 14:02",
`kit.final-state`); `useSettleAway` holds it 4 seconds, paused while the pointer or the focus is
on it, then it fades out and its height and the space above it close. Under reduced motion it only
fades. A test puts in its own motion with `SettleMotionProvider` instead of stubbing the browser's.
Cards that ended in the same read hold and go as one with `useSettleAwayTogether`
(`kit.settle-together`), as the Inbox's rows do.

## List column

Every new-design screen sizes its list column with `listColumnClass` (`kit.list-column`, imported
from `@halonicjs/studio-kit/list-column`, decision HAL-20769): 34% of the room it sits in, at most
380px and at least 208px. A screen adds its own layout classes, such as `shrink-0`, but never its
own size, so a later change is one edit.

## More contrast

When macOS or Linux asks for more contrast (`prefers-contrast: more`), colours aren't forced, so
`theme.css` raises its own tokens (component specs 23.5): `fg-muted` and `fg-subtle` darken,
`border`, `border-strong` and the shadows' edge take the 3:1 `border-control`, and the focus ring's
accent grows from 2px to 3px, the inset ring's too. A focused field's soft ring becomes a 1px ring in its edge colour,
and `selected-forced` outlines a selected tab or row in `border-control`. Fills and status colours
don't change. A part adds the rest with `contrast-more:` classes: chips' edges in their own colour,
and 60% instead of 45% for a waiting button. Windows high-contrast mode wins where both apply.

## Checks

`pnpm turbo run test --filter=@halonicjs/studio-kit` reads `theme.css` and checks that:

- every colour has a light and a dark value;
- every text colour passes WCAG AA (4.5:1) and every control edge 3:1 on the surfaces it's used on,
  in both modes, with see-through colours (status chips) blended over each surface they can sit on;
- the radius, spacing, shadow, animation, breakpoint, layer and duration tokens are exactly the
  agreed set, and the shell's layout sizes keep their values, so a change is visible in review;
- the halo utilities are exactly six, hold no hard-coded colour, and keep text at 4.5:1 with each
  of the four frame colour presets;
- `bg-tab-hover` is `surface` at 45% over the frame, and `fg`, `fg-muted` and `accent-text` keep
  4.5:1 on it at both ends of the frame with each preset;
- the agent orb's edges keep 3:1 and text keeps 4.5:1 on the stack shades, and each shade is darker
  than the card in front;
- the focus rings never remove the outline, so they show in Windows high-contrast mode;
- a heading with `tabindex="-1"` wears the focus ring without a class, and no Studio heading that
  takes focus from code carries `outline-none`;
- the more-contrast block raises exactly its seven variables, and the raised text colours gain
  contrast on every surface;
- the kit imports no other Studio package, in any import form.

The pointer cursor (`theme-cursor.css`) has its check in the Studio app, because it reads the
shell, every feature and the app too: `pnpm turbo run test --filter=@halonicjs/app-studio` fails an
element with an `onClick` that has no clickable tag or role and no `cursor-*` class, and any
`cursor-default` or `cursor-auto` class. An element that needs no pointer says why in a
`pointer-check-ignore:` comment in the three lines above it.

After tuning a colour, run the tests and adjust until they pass.

## ActionBar

The bar an opened page or sheet puts on the bottom edge instead of the bottom navigation: Try it on
the agent page, the decision bar on an Inbox card, a form sheet's confirming button. It's **the
last row of the page's column**, under the scroll area, never `position: fixed`, so nothing hides
behind it and no screen pads its content. A `surface` fill, a `border` line on top, padding 12px
16px and the safe area at the bottom; it grows with its content.

```tsx
<ActionBar
  rows={[
    [{ label: "Approve", variant: "primary", onClick: approve }],
    [
      { label: "Ask for changes", onClick: ask },
      { label: "Reject", onClick: reject },
    ],
  ]}
/>;
```

- Every button is `size="touch"` (48px) and full width. Two in a row share it equally with 8px
  between them, and **stack** in the same order when either label doesn't fit its half (at 320px,
  "Ask for changes" doesn't).
- **At most one `primary` or `danger`, and it comes first.** The bar throws otherwise: it's the
  screen's mistake, not the user's. `danger` is for a decision that deletes or removes something
  (a form sheet's "Delete agent"). Reject is `secondary`, not red: it's a decision, not a removal.
- `note` is a line above the buttons in `text-small`, in its tone (`muted`, `warning`, `danger`),
  never shortened: "Sending is off until you connect Gmail."
- `lead` is an optional row on top, above the note and the buttons, in the same bar: the review
  row while the assistant has changes to review (‹, "The assistant changed 3 things here" with the
  Important chip, ›). The page draws the row, since only it knows the count and where ‹ and › go;
  the bar keeps it inside, so it's one bar, not two.
- While one button is `busy`, the others are unavailable, with the busy one as their reason.
- **When the action can't happen at all, don't render the bar.** A disabled bar looks broken.
- `whileTyping`: `"ride"` (the default) stays on the keyboard, for a bar that confirms what you
  type (a form sheet's button, the decision bar). `"hide"` steps aside while a kit text field in
  the page's scroll area has focus, for a bar about something else (Run now, Try it), so it can't
  cover the field's error. It's one CSS rule: the shell's page column carries the class `page`, its
  scroll area `page-scroll`, and the kit's Input and TextArea carry `data-text-entry`. jsdom can't
  evaluate `:has()`, so the browser check lives with the shell's Playwright tests.

**A wait step's decision bar** (an approval or a choice a workflow asks for, component specs 20.6)
gets its rows from `decisionRows`, given the step's events in file order:

```tsx
<ActionBar rows={decisionRows([approve, askForChanges, reject])} />;
```

The first event is `primary` on its own row. The others are `secondary`: one on its own row, two
side by side, three or more stacked. Nothing is red. Labels are never shortened, and two that share
a row stack when one doesn't fit, as above. The card keeps the rest: it ignores taps for about a
second after it opens, marks the tapped event `busy` ("Approving…") while it decides, and replaces
the bar with the decided callout afterwards.

## Button

The kit's button: a native `<button>`, `type="button"` unless it submits a form.

```tsx
<Button variant="primary" onClick={createAgent}>
  New agent
</Button>;
<Button variant="ghost" icon={<CloseIcon />} label="Close Support reply" onClick={close} />;
```

| Prop | What it is |
| --- | --- |
| `variant` | `primary` once per view, `secondary` (the default), `ghost` for Cancel, `soft` (a grey fill) only for the round buttons inside a prompt box, `danger-outline` for a destructive action that opens a confirm, `danger` only to confirm it |
| `size` | `xs` 20px in the caption type, only for the status bar (on a touch screen it stays 20px with a 48px hit area; on a phone it grows to 40px); `sm` 28px, `md` 32px (the default), `lg` 40px, `prompt` 36px only for the round buttons inside a prompt box (it keeps 36px on touch, with a 48px hit area), `touch` 48px for a phone's bottom bar or sheet |
| `block` | Full width |
| `icon` | A 16px icon before the label. With `label` and no children, the button is a square icon button |
| `label` | An icon button's name, saying what and which: "Close Support reply", never just "Close" |
| `round` | An icon button only: a circle instead of a square, for the ✕ at the end of a round chip (a Tools chip), so its high-contrast edge and hover fill follow the chip's round end |
| `pressed` | An icon button only: a toggle's state, set while what it opens is open (the Messenger's activity panel). Sets `aria-pressed`; leave it out on a button that isn't a toggle |
| `busy` | While its request runs: the spinner takes the icon's place, `aria-busy`, clicks ignored |
| `busyLabel` | The label while busy ("Creating…"). Both labels share one cell, so the width never changes. They're centred in it, except on a ghost button, which has no box at rest: there they start at its edge, so the label stays next to the text beside it |
| `busyAlign` | With `busyLabel`: `start` or `center`, where the two labels sit in the kept width. A ghost button in a centred column (Welcome's Open demo) or at the end of a row that wraps (a proposal's Reject and Accept) takes `center` |
| `ring` | Where the keyboard focus ring goes: `outside` (the default), or `inset`, drawn inside the button. Use `inset` only for a button at the edge of a scrolling box, which would clip the outer ring there (see below) |
| `name` | A button with words only: what screen readers hear when the words leave something out, starting with those words ("Next: Approve this reply?, 2 left" for "Next: Approve this reply? · 2 left") |
| `unavailable` | `{ reason }`: the `id` of the visible text that says why the button can't be used now; its first line is also the button's tooltip |
| `type` | `submit` only for a form's confirming button |

**There's no `disabled` prop.** A disabled button drops out of the Tab order, so someone on a
keyboard loses their place and never hears why. A button that can't be used takes
`unavailable={{ reason }}` instead: it stays focusable, ignores clicks (and doesn't submit its form),
and screen readers hear the reason through `aria-describedby`. Hover and keyboard focus show the
reason's first line as the button's tooltip, as any Tooltip shows: after 500ms of hover or at once
on focus, and Escape hides it. The tooltip is hidden from screen readers, so they read the reason
once. Write the reason next to it, never only in a tooltip: touch never shows one. A reason that
names several ids gives the first one's first line, as laid out on the page.

```tsx
<Button unavailable={{ reason: "updates-reason" }}>Make a version</Button>;
<p id="updates-reason">Finish getting updates first.</p>;
```

| State | What shows |
| --- | --- |
| Default | `primary` fill, `secondary` white with a `border-strong` edge, `ghost` no fill, `danger-outline` `surface` with a `danger` edge and `danger` text, `danger` fill |
| Hover | `primary-hover`, `surface-subtle`, `surface-muted` with `fg` text, `danger-soft`, `danger-hover`; a press the same |
| Focus | The standard focus ring; with `ring="inset"` the same ring, drawn inside the button |
| Pressed | The hover look, kept while `pressed`: a ghost button's `surface-muted` tile with `fg` text (`surface` on a tint); a 2px outline in high contrast |
| Unavailable | 45% opacity, `not-allowed` cursor; hover and keyboard focus show the reason's first line as a Tooltip, and nothing else changes; its reason is read with it, once |
| Busy | The spinner in the icon's place (in front of the label when there's no icon); the label stays |
| Error | None: a failed action shows a toast or a field error, never a red button |

**Red means it cuts something off; filled red means you're confirming it.** A destructive action on
a row or under a list (Revoke, Revoke all) is `danger-outline` and opens a confirm, whose confirming
button is `danger`. Never use `danger-outline` for the confirm itself, in a menu (use the Menu's
`danger` item) or on a tinted box (Callout, Toast). It always has words, never only an icon, and
a row has at most one.

**On a phone and on a touch screen** (`phone:` and `touch:`), `sm` and `md` render at `lg` (40px),
and every size gets a 48px hit area (`hit-touch`), drawn round the button so its look doesn't
change. Icon buttons become 40px squares on a touch screen, beside the 40px text buttons, and
48px squares with a 20px icon on a phone. A `touch` button's label wraps between
words, so at large text it grows taller, never wider than its column.

**In a narrow box** (a status box at 400 % zoom), a `sm`, `md` or `lg` button is never wider than
the box: its label wraps between words, centred, and the button grows taller. On one line nothing
changes. An `xs` button stays on one line, so the status bar keeps its height.

**At the edge of a scrolling box**, the box clips a ring drawn outside the button, so the button
takes `ring="inset"` and draws the same ring inside itself (`focus-ring-inset`,
`kit.button-ring-inset`). Four buttons use it today: one in the last column of a scrolling
grid (a collection record's ⋮), Home's New chat, which sits flush on the edge of Home's scrolling
list column, and two pulled out to the box's edge so their labels start where
the text above them starts: the Library's Try again under its stale-list line, pulled 13px into the
16px padding of the scrolling list column, which leaves 3px where the outer ring needs 4px, and
Home's Try again under its failure line, whose start padding is the pull itself (13px, 17px on
touch), so the button's edge sits on the column's edge. Every other button keeps the outer ring.

One limit: in Windows high-contrast mode the ring is the `Highlight` outline, 2px wide at a -2px
offset. It starts at the button's very edge, where the ring otherwise starts inside the button's
1px border. A button whose edge sits past the box's edge still loses that part of the outline: on a
touch screen, or in a window under 600px wide, the Library's Try again is pulled 17px against the
16px of padding, so 1px of it is cut on that side. Home's Try again keeps its whole outline, as
its edge never passes the column's.

**On a tinted fill**, wrap a ghost button in `<OnTintContext value={true}>`: its label turns
`accent-text` and its hover fill `surface`, so it stands out from the tint instead of greying it.
The Callout does this for its actions, and the shell's save note on the status bar's problem fill.

## Card

A self-contained summary on a page: a routine, a model provider, a stat. Never a card inside a
card.

```tsx
<Card title="Model providers" actions={addButton}>
  …
</Card>;
<Card label="When" actions={onSwitch}>
  Every weekday at 9:00
</Card>;
<Card onClick={openRoutine}>…</Card>;
```

| Prop | What it is |
| --- | --- |
| `title` | The header's title in `text-section`, a heading (`headingLevel`, 3 by default) |
| `label` | Instead of a title: a small caption label in capitals, such as the routine's When and Starts |
| `actions` | On the right of the header, or under the name when both don't fit on one row: `sm` ghost buttons, a switch or a short note. Only with a `title` or `label` |
| `onClick` | The whole card is one `<button>`: no header, nothing clickable, only phrasing content inside |
| `state` | `disabled` for a Paused or Not connected card, which still says why; `error` |

A card with a title or a label is a `<section>` named by it. Write the label in sentence case
("When"): CSS draws the capitals, so a screen reader says the word, not the letters. An empty
title or label counts as none, but never takes the actions with it: they keep their header row,
in an unnamed `<div>`.

The name and the actions share one header row while both fit. When they don't, as with a note
beside a title in a narrow window, the actions move to a second row under the name, left-aligned
and 4px below it, so the name stays on one line. A name wraps only when it alone is wider than the
card (`e2e/card-head.spec.ts`).

Inside an interactive card put only phrasing content: text, `<span>`s and icons, never a `<div>`,
`<p>` or heading, because it all sits inside a `<button>`.

| State | What shows |
| --- | --- |
| Default | `surface`, a 1px `border` edge, a 12px radius, no shadow |
| Hover | Only an interactive card: a `border-strong` edge (an error card keeps its `danger` edge) and `shadow-1` |
| Focus | Only an interactive card: the standard focus ring |
| Disabled | Title or label in `fg-disabled` (no header: the whole box), no hover. Still opens, to say why |
| Error | A `danger` edge. The card's content says what failed, with a way to open it |

**On a phone** cards are rare: lists are flush instead. An interactive card shows the
`surface-subtle` fill while pressed and has no hover.

## Dialog

A decision or a short form that must be finished or cancelled. It replaces every native
`prompt`, `confirm` and `alert`. It's a native `<dialog>` opened with `showModal()`, so the focus
trap, the inert page behind it and Escape come from the browser. **Mounting it opens it**; the
screen unmounts it to close it.

```tsx
{
  deleting ? (
    <Dialog
      title="Delete agent?"
      confirm={{ label: "Delete agent", variant: "danger", busyLabel: "Deleting…" }}
      busy={busy}
      error={error}
      onConfirm={remove}
      onCancel={() => setDeleting(false)}
      returnFocus={() => nextRowOrEmptyTitle()}
    >
      Sorter and its history are deleted from this workspace.
    </Dialog>
  ) : null;
}
```

| Prop | What it is |
| --- | --- |
| `title` | The dialog's name, in `text-heading` |
| `size` | `sm` 500px (the default), `md` 560px for a form with hints, `lg` 720px for Settings |
| `height` | A fixed height in px instead of one that follows the content (Settings: 640). Desktop |
| `flush` | No body padding, for a body that lays out and scrolls its own columns |
| `form` | The body is a form: the confirming button submits it, focus starts in the first field |
| `initialFocus` | A form on the desktop: where focus starts instead of the first field, such as the first agent to pick above Add a subagent's name box |
| `confirm` | `{ label, variant?, busyLabel, unavailable? }`: "Delete agent", `primary` or `danger` |
| `onConfirm` | The confirming button or a submit. Clear `error` first, then check the fields |
| `cancelLabel` | "Cancel" by default, or what cancelling does: "Not now" |
| `cancelButton` | `false` leaves only the confirming button, for a result with one way on: "Sandbox removed" · **Close** |
| `onCancel` | Cancel, the ✕, Escape and the overlay. The screen unmounts the Dialog |
| `closeButton` | `false` removes the ✕, for a decision whose cancel button says what it does |
| `closeLabel` | The ✕'s name: "Close" and the title by default, without a trailing "?". On a phone's form sheet, Close's name: "Close, keeps your message" |
| `closeWhileBusy` | A phone's form sheet only: Close works while busy, for a wait that closing doesn't stop |
| `busy` | The request runs: the confirming button is busy and the rest of the Dialog waits |
| `error` | A failed request's message, read through the alert slot at the end of the body |
| `retryLabel` | With `error`: a ghost **Try again** in the failure's Callout that confirms again |
| `errorAction` | With `error`: the Callout's action in place of `retryLabel`, for a way on other than sending again: **Open run** |
| `footnote` | One short line above the buttons, outside the body's scroll area: the trust check's last line |
| `returnFocus` | Where focus goes on close when the opener has gone or is inert (23 A2) |
| `focusTitle` | Focus starts on the title, for a Dialog that shows something to read first: Check this computer |

Never wider than the window less 32px nor taller than the window less 64px; the body scrolls and
the header, the footnote and the footer don't. When the window is short (`short:`, under 36em),
the header and the footnote scroll with the body and only the footer stays. It fades in over the `overlay` colour with the enter
easing, nothing else moves.

| State | What happens |
| --- | --- |
| Open | Focus on the title with `focusTitle`, else on the first field of a form (or its `initialFocus`), or on Cancel in a confirmation |
| Cancel | Escape runs the same `onCancel` as Cancel. The overlay cancels only before anything was typed |
| Incomplete | The confirming button stays pressable; the screen shows every field error, focuses the first |
| Busy | The confirming button is busy; Cancel and ✕ are unavailable; Escape and the overlay wait |
| Error | `error` shows a `danger` Callout as the last thing in the body. Focus stays on the button |

**The alert slot.** The body ends in an always-mounted `role="alert"` with no box of its own, so
screen readers know it before the error arrives and it takes no room while empty. On each attempt
it empties, and fills again a frame after the request ends, so a second failure with the same
words is read again. The Callout inside it has no role. **Clear `error` at the start of
`onConfirm`**, or a field error that stops the request leaves the old failure to be read out again.

**The ✕'s name** is "Close" and the title, without a trailing "?": "Delete agent?" gives "Close
Delete agent". A title that starts with "Close" passes `closeLabel`, so "Close Acme?" has a ✕
named "Keep Acme open".

**Focus goes back** to the element that opened the Dialog. When that element has gone (a deleted
row) or is inert, it goes to `returnFocus()`, which runs after the close, so it can name an
element the same change added; else to the page's `h1`. Never to `body`. When nothing had focus
as it opened, there's no opener, so the same fallbacks apply. The page's `h1` needs
`tabIndex={-1}`, or it can't take focus and focus ends on `body` after all.

**Live regions.** While a Dialog is open, everything outside it is inert, so a screen reader can't
hear the shell's own live regions. Each Dialog has a visually hidden `aria-live="polite"` region
and an `aria-live="assertive"` one (no `role="alert"`), and gives both to the shell's announcer
while it's mounted, so `announce()` writes there. The newest Dialog is on top; when it closes,
the one below it takes over again. The shell connects them once, at its root:

```tsx
<ModalRegionsProvider pushModalRegions={(regions) => announcer.pushModalRegions(regions)}>
  <App />
</ModalRegionsProvider>;
```

A part inside the Dialog reaches its polite region with `useModalPolite()` (`null` outside a
Dialog), for a change it makes in place, such as a line the Dialog redraws: `polite?.say(text)`.

These regions are separate from the alert slot, which carries only the Dialog's own `error`.

**When the browser closes it anyway** (Chrome lets a second Escape through while busy),
`onCancel` still runs. The request carries on, and its result goes to a toast.

**Waiting for it to close.** `useModalOpen()` is `true` while any of the kit's modal dialogs is
open. A part that moves focus after a dialog's work, such as a card whose button that opened the
dialog is gone by then, waits until it is `false`, so the dialog's own focus return comes first.

**On a phone** a confirmation stays a dialog, the screen's width less 16px on each side, with no
✕: its buttons are stacked, full width and 48px, the confirming one first in the DOM, so focus
moves in the order you see.

**A `form` Dialog on a phone is a form sheet** (component specs 15.3): the same `<dialog>` and
props, drawn full screen. Close sits at the top left (it cancels and asks nothing) and the title
takes focus. The fields are padded 12px 16px and 16px apart in a body that scrolls. The confirming
button keeps its `confirm.variant` (`primary` or `danger`) and is full width and 48px in an
`ActionBar` at the bottom, riding on the keyboard, and it
submits the one form, so Enter in a field confirms too. There's no Cancel button: Close is
Cancel. While `busy`, Close is unavailable with the busy button as its reason. A failed submit's
Callout is the last thing in the body, above the bar and 16px under the last field. Parts inside can ask `useInFormSheet()`, so a
long field stays a textarea there instead of folding into a text sheet.

## PaletteBox

The Ctrl K palette's box (component specs 24.3): a modal `<dialog>` with no header or footer of its
own. The shell puts its search row, results and footer inside. It's 600px wide (`w-palette`), 96px
from the top, centred, never closer than 16px to the sides, and grows with its content until 96px
above the window's bottom (`palette-frame`). Fill, radius, shadow, overlay and fade are a Dialog's.

```tsx
{
  searching ? (
    <PaletteBox label="Search" initialFocus={() => box.current} onCancel={close}>
      …
    </PaletteBox>
  ) : null;
}
```

It works as a Dialog does: mounting it opens it, the screen unmounts it to close it, Escape
cancels, focus goes back to the opener, and its own live regions take the shell's announcements
while it's open. Focus starts where `initialFocus` says, the search box, since the palette was
opened to type. **One difference:** a click on the overlay cancels even after typing. A Dialog
stops doing that to keep a form's work, but a palette's words are no work to lose.

## BlockingDialog

A modal the user can't close, for an app that can't work until something is done, such as a
sign-in (`kit.blocking-dialog`). It looks like a Dialog without the ✕ or a footer: a title, one
line under it and its content. Escape, a click on the overlay and a close the browser makes by
itself don't close it; the screen unmounts it once the thing is done. It has `aria-modal="true"`,
is named by its title and described by its line. Use `Dialog` for anything the user may cancel.

## SignInModal and SignInBand

How every app shows a needed sign-in (`kit.sign-in-prompt`); the shell's `SignInPrompt` draws
them, so features don't. `SignInModal` puts the sign-ins an app can't work without in a
`BlockingDialog`, one row each with the provider's logo (or its first letter) and **Sign in**.
`SignInBand` puts the others in a band under the title bar with no dismiss button, and says
"Couldn't check your sign-ins." with **Try again** when a state couldn't be read. A waiting row
shows the phrase to check in the browser; a failed one says so as an alert.

## EmptyState

A list, page or panel with nothing in it yet, or a search with no results. With `tone="error"`,
the same place when it couldn't load, so a screen never confuses "nothing here" with "something
broke". It's centred in the space it replaces, in a 360px column (`max-w-empty`).

```tsx
<EmptyState
  icon={<AgentIcon />}
  title="No agents yet"
  description="An agent does one job for you, such as sorting your mail."
  action={{ label: "New agent", onClick: newAgent }}
  secondaryAction={{ label: "Start from a template", onClick: pickTemplate }}
/>;
<EmptyState plain title="No results for “sorter”" />;
<EmptyState tone="error" title="Couldn't load agents" description={reason} action={retry} />;
<EmptyState tone="error" align="start" title="Couldn't load recent runs" action={retry} />;
<EmptyState tone="error" title="This page stopped working" action={reload} link={copyDetails} />;
```

| Prop | What it is |
| --- | --- |
| `title` | A heading in `text-section` (`headingLevel`, 2 by default); a paragraph when `plain` |
| `description` | One or two sentences that say what the thing is for; for an error, the reason |
| `icon` | A 20px icon in `accent` on a 40px tile. Without one there's no tile |
| `action` | The one primary button: `{ label, onClick, busy? }`. For an error, Try again |
| `secondaryAction` | An optional second way in, a secondary button. Not on an error |
| `link` | Only on a centred error: a quieter step after the button, as an inline link |
| `plain` | No wash and no tile: no search results, and inside small panels |
| `tone` | `error`: the `danger` alert mark in place of the icon, and Try again as secondary |
| `align` | `start`, only for an error: one section of a page couldn't load |
| `titleRef` | The title, which code focuses when the last row of a list goes (23 A2) |

The title has `tabindex="-1"`: it's where focus goes when what had it goes away. Like every heading
that takes focus from code, it wears the focus ring on keyboard focus. The tile and the alert mark
are hidden from screen readers; the title says it all.

Its buttons are `md`. On a phone (the `phone` presentation) a centred Empty state is the screen's one
main action, so its buttons are `touch` (48px) and full width, stacked 8px apart with the primary on
top and the `link` under them. `plain` and `align="start"` keep their size on a phone.

`align="start"` is for an error in one section of a page (Home's Recent runs), so the whole page
doesn't look broken: left-aligned in the 16px inset, the alert mark inline with a
`text-body-strong` title, the reason in `text-small`, and Try again as a secondary `lg` button.
Never show it together with a skeleton.

**On a phone** the column fits the page's 328px, and the `md` buttons draw at 40px, as every
`md` button does there. An empty section inside a page is one line of text, not an Empty state.

## Callout

A message that belongs to one place on a page and stays there until what it's about is dealt
with: the key notice, "problems first", a partial undo, a failed save in a dialog. Not a toast
(a toast reports a result and goes), and not the Empty state's error (which replaces content that
didn't load: a Callout sits above content that's there). It has no close button.

```tsx
<Callout tone="info" icon={<ShieldIcon />}>
  This workspace isn't trusted yet.
</Callout>;
<Callout
  tone="warning"
  title="Couldn't change 3 files"
  files={failed}
  action={{ label: "Try again", onClick: retryFailed }}
  announce="focus"
  ref={callout}
>
  Halonic kept a copy of each.
</Callout>;
```

| Prop | What it is |
| --- | --- |
| `tone` | `info` (also the "neutral" notices), `warning` (nothing was lost), `danger` (wasn't kept) |
| `title` | Optional, in `text-body-strong` |
| `children` | The text, in `text-small` `fg`. Links in it use the normal inline link |
| `files` | File names or paths in mono, which wrap anywhere: three, then "and N more" |
| `icon` | A 16px icon in place of the tone's own, in the tone's colour. The fill never changes |
| `action` | One `{ label, onClick }`, a ghost button under the text, busy while a returned promise runs |
| `announce` | `focus` for a Callout that appears because of something you did, `polite` for one that comes and goes with a state (below) |

The text is `fg`, not the tone's colour: the icon and the fill carry the tone. It wraps and is
never cut, on both sizes. The box has a transparent 1px border, so Windows high contrast, which
drops the fill, still draws it.

**Focus and screen readers.** A Callout that's always there is plain page content: no role, no
focus. One that appears because of something you did, maybe out of sight, takes
`announce="focus"`: it's a `role="group"` named by its title (or its text) and described by its
text and list, with `tabindex="-1"`. The screen scrolls its page to the top, then calls the ref's
`focus()`, which doesn't scroll again. There's no `role="alert"`: a failure that must leave focus
where it is goes through the alert slot that the Dialog and the text sheet own.

**A Callout that comes and goes with a state** (a strip that says the chosen program can't run,
a save that failed) takes `announce="polite"`. Its title, text and files are a `role="status"`
region; its action sits after the region, outside it, so a screen reader hears the words once
when they appear or change, never "Check again Checking…" with them. Keep it on the page and
pass empty `children` while there's nothing to say: it then draws nothing but the empty region,
which has to be there before the words arrive for them to be read.

```tsx
<Callout tone="warning" announce="polite" action={{ label: "Check again", onClick: check }}>
  {strip}
</Callout>;
```

**On a phone** it sits inside the 16px page inset, never flush. Its action's `sm` button draws at
`lg` with a 48px hit area, as every `sm` button does there, and stays under the text.

## Chat parts

The parts both chats draw with: an agent's Try it chat and the Assistant. They take props only and
hold no chat logic: each feature turns its `ChatService` answer into these rows itself.

```tsx
<ChatTranscript label="Chat with Sorter" notice={engineDown ? engineLine : undefined}>
  <ChatMessage from="you">Sort this mail</ChatMessage>
  <ChatMessage from="reply" heading="Sorter said">
    <ChatToolLine state="done">Read the mail</ChatToolLine>
    <ChatText>It's about a refund.</ChatText>
    <ChatEndLine tone="danger" actions={[{ label: "Try again", onClick: sendAgain }]}>
      Sorter's reply failed: Anthropic was busy.
    </ChatEndLine>
  </ChatMessage>
</ChatTranscript>;
<ChatComposer
  label="Message Sorter"
  placeholder="Message Sorter…"
  value={draft}
  onChange={setDraft}
  onSend={send}
  onStop={stop}
  answering={answering}
  line={
    noKey ? (
      <ChatBoxLine tone="warning" actions={[{ label: "Set the key ›", onClick: openKey, look: "link" }]}>
        Sorter has no model it can use: <code>smart</code> needs an API key for Anthropic.
      </ChatBoxLine>
    ) : undefined
  }
/>;
```

| Part | What it is |
| --- | --- |
| `ChatTranscript` | The scrolling column, reading width, newest at the bottom. It stays at the end while a reply grows, unless the reader scrolled up. `notice` is a line above the messages, outside the part that scrolls, such as "The engine isn't answering. Showing what it said last." |
| `ChatMessage` | One row: `from="you"` on the right in a tinted box, or `from="reply"` across the column under a hidden heading ("Sorter said"); `busy` marks a reply `aria-busy` while it is written |
| `ChatText` | A text step of a reply, in `text-reading`, keeping its line breaks. Its Markdown never becomes HTML and loads no image. A link shows its words and its address as text that opens nothing; with `openLink` (such as `useOpenExternal()`, for an agent's message) the words are an `ExternalLink` that opens outside the app |
| `ChatToolLine` | One quiet line per tool call: spinner while `running`, tick when `done`, alert mark in `danger` when `failed` |
| `ChatEndLine` | The line that ends a reply: `danger` for a failure, `plain` for "Stopped by you." and the like, with its actions (a `button`, or a `link` for a way to another place). A `button` given `unavailable` waits in its place with a visible reason, as Try again does while the engine isn't answering |
| `ChatComposer` | The new design's message box (HAL-20728): a floating pill with 26px corners (`rounded-composer`), at least 52px tall (`min-h-composer`), on the raised surface with `shadow-composer`, its edge (`border-composer`) see-through in light and the old divider's `#1B2638` in dark until focus turns it `accent` (`border-control` under More contrast), with its round Send inside it at the right, grey while blank and blue once there's text, and an optional round `leading` button at the left. Enter sends, Shift Enter adds a line; while `answering` the button is **Stop**, the same button, so focus stays. `sendUnavailable` makes Send wait with a visible reason. `line` goes under the box. A `picker` (such as a channel's `@` members) opens a list above the box: the box is then a combobox naming the active row with `aria-activedescendant`, ↑↓ move it, Enter picks it instead of sending, Esc calls `onClose`, and focus stays in the box |
| `ChatBoxLine` | The line under the box: `warning` (triangle) for what stops a message, such as no key or a key in the message, `muted` for a calm fact; its actions follow the sentence |

Nothing in the transcript is a live region: a reply isn't read while it streams in. The composer's line under the box sits in a status region, so it's read once when it appears. The feature announces the
end of a reply ("Sorter replied.") through the shell's announcer, once.

## StatusChip

The state of an item, in a row, a card header or a panel. It isn't interactive: something you can
click is a Button or a row, never a chip.

```tsx
<StatusChip tone="running" dot>
  Running
</StatusChip>;
<StatusChip tone="outline">Test</StatusChip>;
<StatusChip tone="accent" shape="count" name="3 waiting">
  3
</StatusChip>;
```

| Prop | What it is |
| --- | --- |
| `tone` | `neutral` (the default), `accent`, `running`, `warning` ("Needs you"), `danger`, `success`, and `outline` for a tag such as Test |
| `dot` | A still 6px dot before the word, for a live state |
| `shape` | `count` for the round counter on a sidebar item or a tab, with tabular figures |
| `name` | A count's words, required with `count`: "3 waiting". Screen readers hear them instead of the bare number |

Always a word or a number: the colour is never the only sign. Each coloured tone is its colour on
its own `-soft` fill. Every chip carries a 1px see-through edge, which Windows high-contrast mode
draws, and which turns the chip's own colour when the system asks for more contrast. A tag's
edge is always `border-strong`.

There's no hover, focus or disabled state, and the `danger` tone is the error state. On a phone the
chip keeps its size; when it doesn't fit beside a row's title, the row puts it under the title.

## Tabs

A page's own views: Flow / Configuration / Runs. Not the window tabs in the title bar, which
belong to the shell.

```tsx
<Tabs
  label="Workflow views"
  tabs={[
    { id: "flow", label: "Flow" },
    {
      id: "configuration",
      label: "Configuration",
      count: { value: 2, tone: "danger", name: "2 errors" },
    },
    { id: "runs", label: "Runs" },
  ]}
  selected={view}
  onSelect={setView}
>
  {viewContent}
</Tabs>;
```

| Prop | What it is |
| --- | --- |
| `label` | The tab list's name: "Workflow views" |
| `tabs` | Each tab's `id`, full `label`, optional 16px `icon`, `count` and `disabled` |
| `selected` | The selected tab's `id`. The page keeps it, so it remembers its tab while it's on the stack |
| `onSelect` | Called with the tab's `id` when another tab is picked |
| `fill` | Equal parts across the column, at least 48px high. On by default on a phone, off on desktop |
| `sticky` | The tabs stay at the top of the scroll area, on a `surface` fill, so their counters stay in view |
| `children` | The selected tab's view, inside the one `tabpanel` |

A `count` is `{ value, tone, name }`: an `accent` chip, `warning` when it counts what waits for
a person ("1 needs you"), or `danger` when it counts errors. The number is hidden from screen
readers, which hear its `name` instead: "Configuration, 2 errors". The tab itself never turns red.
A tab without a count can show `running: { name: "1 running" }`: a still 6px `running` dot after
the label (never breathing, `CanvasText` in high contrast), read as "Runs, 1 running".

**Tabs apart from their panel.** When the views are picked in a header, away from the view itself
(the item page), use `TabList` and `TabPanel` with the same ids from `useTabIds()`. They draw and
behave as `Tabs` does:

```tsx
const ids = useTabIds();
<header>
  <TabList label="Workflow views" tabs={views} selected={view} onSelect={setView} ids={ids} />
</header>;
<TabPanel ids={ids} tabs={views} selected={view}>
  {viewContent}
</TabPanel>;
```

Without `fill`, the labels sit on one line. When the tabs are wider than their column, as at
200% text, each label wraps inside its tab instead of running out of it.

**Keyboard.** Only the selected tab is in the Tab order. The left and right arrow keys move to
the next tab and select it, wrapping round; Home and End jump to the ends. Disabled tabs are
skipped. Switching is instant, with no sliding indicator, and never adds to Back.

| State | What shows |
| --- | --- |
| Default | `fg-muted` text on the `surface-muted` track, 28px high |
| Selected | A `surface` fill, `fg` text at weight 500, `shadow-1` |
| Hover | Text `fg`, no fill change |
| Focus | The standard focus ring |
| Disabled | `fg-disabled`, clicks ignored, skipped by the arrow keys (`aria-disabled`) |
| Error | A `danger` counter on the tab whose view has errors |

**A column of pages.** For a list of pages beside the page itself (an agent's or a workflow's
Configuration), give `TabList` `orientation="vertical"`. The page lays out the column (its width,
padding and edge); the list fills it with rows, and its `TabPanel` sits beside it:

```tsx
const ids = useTabIds();
<div className="flex">
  <div className="w-52 shrink-0 border-e border-border px-2 py-4">
    <TabList
      label="Pages"
      orientation="vertical"
      tabs={pages}
      selected={page}
      onSelect={setPage}
      ids={ids}
    />
  </div>
  <TabPanel ids={ids} tabs={pages} selected={page} className="min-w-0 flex-1">
    {pageContent}
  </TabPanel>
</div>;
```

The up and down arrow keys move and select instead of left and right; Home, End and the one Tab
stop work as above. A counter or running dot sits at the end of its row. `fill` doesn't apply.

On a phone a side column leaves the page too little width, so there the same list goes across the
top as a horizontal `TabList` (the segmented look) and the page sits below it at the full width. Pick
the orientation from `usePresentation()`, so it stays one list:
`orientation={usePresentation() === "phone" ? "horizontal" : "vertical"}`.

| State | What shows |
| --- | --- |
| Default | `fg-muted` text, a row at least 32px high (48px on a touch screen), labels wrap |
| Selected | An `accent-soft` fill, `fg` text at weight 500; a 1px `CanvasText` outline in high contrast |
| Hover | Text `fg` on a `surface-subtle` fill |
| Focus | The standard focus ring |
| Disabled | As above |

**On a phone** (`fill`, from the presentation context) the track spans the page column and the
tabs share it equally, each at least 48px high with 4px 8px padding. A label wraps between words
and the counter follows it like one more word. A tab is never narrower than its longest word, in
the selected weight, so switching doesn't move the tabs: at 320px "Behaviour" keeps its word and
Model, Harness and Tools share the rest. When the words don't fit side by side, as at 200% text,
the tabs go on to another row, and every row then holds as many tabs as the others, as near as it
can without one more row: at 320px Behaviour · Model · Harness · Tools · Subagents is three and
two, not four and one, so no tab stretches alone across a row. Only a word wider than the whole
track breaks, without a hyphen. Labels are never shortened and the tabs never scroll sideways.
**On a touch screen** at desktop width a tab renders at 40px with a 48px hit area.

**In high contrast** the selected tab keeps an outline: forced colours drops its fill and shadow and
keeps a 1px `CanvasText` outline instead (with more contrast, a 1px `border-control` one). A
disabled tab turns `GrayText` (`text-forced-disabled`).

## SheetFrame

The frame the picker, text and form sheets share (component specs 15.3), for a phone sheet of
the screen's own, such as the shell's Search sheet: a full-screen `<dialog>` opened with
`showModal()`, with the phone top bar as its header (**Close** at the left, the title, an actions
slot) and a body that scrolls on its own. Mount it to open it and unmount it to close it. Focus
starts on its title, or on `initialFocus`, and goes back to the opener; Escape and Android back
call `onCancel`.

```tsx
<SheetFrame title="Search" onClose={close} onCancel={close} initialFocus={() => box.current}>
  …
</SheetFrame>
```

## PickerSheet

The phone's picker (component specs 15.3): a full-screen sheet with **Close** at the top left and
the field's label as its title. It's what the Select becomes on a phone, what the filter chips'
picker opens, and the chat's model chip and the "add" pickers use it too. Mount it to open it and
unmount it to close it; focus starts on the title and goes back to the opener.

```tsx
{
  picking ? (
    <PickerSheet
      title="Model"
      options={[
        { value: "sonnet", label: "Sonnet", description: "€3 per million words in" },
        { value: "opus", label: "Opus", unavailable: { reason: "Needs an Anthropic key." } },
      ]}
      value={model}
      empty="No models yet. Add a provider in Settings."
      onPick={(next) => {
        save(next);
        setPicking(false);
      }}
      onClose={() => setPicking(false)}
    />
  ) : null;
}
```

- The options are **native radios** in one radio group (`appearance: none`), so screen readers
  hear a radio group. A row is padded 8px 16px, 56px with a description, 48px without, with a
  1px line under it (the last row too); the picked option has a 20px `accent` check at the right.
- **A tap, Enter or Space picks**: `onPick` once, and the screen saves (as on desktop) and unmounts
  the sheet. **The arrow keys only move the check.** Browsers fire `click` on the radio an arrow
  moves to, so a click in the same task as an arrow key isn't a pick.
- **Close, Escape and Android back** call `onClose`. Nothing was picked, so the field keeps its
  value.
- An `unavailable` option stays listed, native `disabled` (the one place the kit uses it, 23 A1),
  with its reason as its description. Never hide an option.
- `explanation` is a line at the top ("Only models that Claude Code can use."). From 11 options
  (`PICKER_SEARCH_FROM`) a search field narrows the list by name. With no options, `empty` says
  what's missing and where to add it.

The frame (full screen at `--app-height`, the phone top bar, the Dialog's modal focus, Escape and
live regions) is shared with the text and form sheets.

## Presentation

How the Studio is laid out: `desktop` or `phone`. The shell reads the width once, with
`matchMedia` and `PHONE_MAX_WIDTH`, and sets it at its root; without a provider it's `desktop`.

```tsx
<PresentationProvider presentation={isPhone ? "phone" : "desktop"}>
  <App />
</PresentationProvider>;
```

Parts that become a different element or layout on a phone (Select, Dialog, Tabs, Side panel)
read it with `usePresentation()`. A size change is a `phone:` class instead: no kit part reads the
window width. Tests set the provider directly.

`touch:` follows a coarse pointer at any width. A phone with a coarse pointer matches both, and
`phone:` wins: theme-utilities.css declares it after `touch:`.

## On a muted fill

A neutral fill on a `surface-muted` fill disappears, so it steps up with `on-muted:`
(`on-muted:bg-border on-muted:text-fg`). The muted fill marks itself: `data-fill="muted"` while it
is muted (an unselected tab, the active menu item, the open `PlainRow`), `data-hover-fill="muted"`
when it's muted only on hover and press (a `plain` List's row, a filter chip that is off),
`data-focus-fill="muted"` when it's also muted while focus is inside it (no kit part sets it now),
and `data-focus-visible-fill="muted"` when it's muted while keyboard focus is inside it, but not
after a click (a `plain` List's row). `PlainRow` and a `plain` List's rows set them themselves. A
hovered `PlainRow` is filled `surface-subtle` and marks nothing, so a tile on it stays as it is.
With more contrast `border` is too dark under `fg`, so the step is
`surface` instead (`contrast-more:on-muted:bg-surface`), set apart by the chip's own edge.

An `Avatar`'s neutral tile steps up to `surface` (`on-muted:bg-surface`), so its circle stays
visible on an open `PlainRow` and on a hovered or open `plain` List row (`kit.avatar-on-row-fill`).

A coloured chip's soft fill is see-through, so on a muted fill it would darken with it and drop
its text below 4.5:1, as the "Needs you" counter on an unselected tab did. There it lays its soft
fill over `surface` (`on-muted:bg-over-surface-warning-soft`) and looks just as it does on a page.
Attention's soft fill is opaque, so it stays as it is.

## ListColumnHeader

The header over a list column, the same in every place: "Inbox", "Runs". Not `ListHeading`, which
names a group of rows inside a list.

```tsx
<ListColumnHeader title="Inbox" actions={<Button onClick={newRequest}>New request</Button>} />;
<ListColumnHeader title="Runs" detail="2 running" line="Today: 14 runs · $1.20" />;
```

| Prop | What it is |
| --- | --- |
| `title` | The column's name. Cut with an ellipsis |
| `detail` | A muted note beside the title, such as "2 running". Never cut |
| `actions` | What the column offers, at the end of the bar, 8px apart: a button, a ⋮ menu. Never shrunk |
| `line` | One muted line under the bar, such as today's summary. It wraps |
| `headingLevel` | 1 by default; 2 where the page beside the column has the `h1` |
| `id` | The heading's, so the list under it can point `aria-labelledby` at it |

A 64px bar with 20px at its sides and no line or shadow under it. The title is `text-list-title`
(22px on a 28px line, regular), a step between `text-heading` and `text-title` made for this
header. The detail sits inside the heading in `text-body` and `fg-muted`; screen readers hear a
comma before it: "Runs, 2 running". The line is `text-body` in `fg-muted`, 10px under the title.

## ListHeading

The heading over a group of rows. The List draws it for its own `heading` and each group's; it's exported
alone for a list the kit doesn't draw, such as the shell's Settings nav.

```tsx
<ListHeading name="Acme" detail="Workspace settings" />;
<ListHeading name="Acme" detail="Workspace settings" id="settings-acme" layout="stacked" />;
```

| Prop | What it is |
| --- | --- |
| `name` | The group's name, in sentence case: CSS draws the capitals. It may be cut, except in the `end` layout, where it wraps |
| `detail` | Says which group: "Workspace settings". Never cut |
| `headingLevel` | 2 by default; 3 or 4 where the list sits under a panel's own headings |
| `id` | So the list it names can point `aria-labelledby` at it |
| `layout` | `inline` (the default): name · detail. `stacked`: the name over the detail. `end`: for a chip, such as a count; the chip at the end of the name's line, no "·"; the name keeps at least 60% of the line, and a chip that doesn't fit beside it moves under the name, at the start |

`text-label` in capitals, `fg-muted`, padded 16px on top and 4px below, and 16px in a bordered or
flush List, 12px in a plain one, so its text starts where the rows' content does. The "·" is hidden from screen readers, which hear a comma instead:
"Acme, Workspace settings". When the detail doesn't fit after the name (at 320px and 200% text),
it moves onto its own line, and a detail too long even for that wraps. Use `stacked` in a narrow
column, such as the Settings list column. Use `end` for a chip, as Changes' "Since your last version"
count: the chip sits at the end of the heading's line and the name wraps beside it rather than be cut.
The name keeps at least 60% of the line; a chip that doesn't fit beside that moves under the name, at
the start.

`InsetListHeading` is the same heading with its `inset` chosen: `default` (16px) or `plain`
(12px). Use it with `plain` for a heading drawn outside a plain List but over its rows, so it
lines up with them, as Changes' "Since your last version" when only other files changed.

## Disclosure

A row that opens more in place: "How the budget works". It's a native `<details>`, so the
browser opens and closes it with a click, Enter and Space, and screen readers hear whether it's
open.

```tsx
<Disclosure summary="How the budget works">Budgets reset on the first of each month.</Disclosure>;
<Disclosure label="What's in it" summary="3 items" tone="value">
  Sorter, Inbox sort and Weekly summary.
</Disclosure>;
```

| Prop | What it is |
| --- | --- |
| `summary` | The row's words. They wrap; they're never cut |
| `openSummary` | The row's words while it's open, when they say what activating it does: "Show the report" · "Hide the report" |
| `tone` | `label` (the default) in `text-body-strong`, or `value` in `text-body` |
| `defaultOpen` | Open when it first renders; after that the user opens and closes it |
| `label` | A caption above the row, for a summary that's only a value |
| `mark` | `warning` puts the triangle in the attention colour before the words, hidden from screen readers, when the rows inside carry a warning |
| `children` | What opens, in `text-small` `fg-muted` in the 16px inset. Nothing clickable goes in the row itself |

The row is at least 48px, padded 0 16px, with a 20px chevron in `fg-subtle` at the right: down
when closed, up when open, flipped with no animation. Hover is `surface-subtle` and focus is the
inset ring. A `label` is shown above the row and hidden from screen readers, which hear it inside
the row instead: "What's in it, 3 items, collapsed". The Disclosure draws no lines of its own; in
a flush List it takes the List's line like any row. In forced colours the row keeps the text colour,
not the link colour some browsers give a summary.

## List

A group of rows: agents, routines, runs, files in a picker. The screen gives the rows as data; the
List draws them.

```tsx
<List
  heading={{ name: "Agents" }}
  rows={agents.map((agent) => ({
    id: agent.id,
    title: agent.name,
    meta: agent.model,
    trailing: <StatusChip tone="running">Running</StatusChip>,
    more: { label: `More actions for ${agent.name}`, onClick: openMenu },
  }))}
  onOpen={openAgent}
/>;
```

| Prop | What it is |
| --- | --- |
| `rows` | The rows, each with a stable `id` (never the index) and the parts below |
| `heading` | `{ name, detail }`, drawn above the list with [`ListHeading`](#listheading); names it |
| `headingLevel` | 2 by default |
| `label` | The list's name when it has no heading: "Agents". A list needs one of the two |
| `groups` | In place of `rows`: `ListGroup`s, `{ id, heading: { name, detail }, rows }`, each under its own heading. Needs `label` |
| `groupHeadingLevel` | The groups' headings' level, 3 by default |
| `onOpen` | Called with a row's `id` on Enter or a click |
| `onOpenInNewTab` | Called on Ctrl Enter (⌘ Enter), a Ctrl-click (⌘-click) or a middle click |
| `selection` | `{ selected, onToggle, multiple, verb }`: the screen keeps the set, Space toggles a row |
| `current` | The row whose item shows beside the list, as the Inbox's open item: the `surface-muted` fill with no bar and `aria-current`, but not selected, and it still opens |
| `dense` | 32px rows, for menus and pickers |
| `flush` | No outer border or radius, lines from 16px. On by default on a phone. `"rounded"` is for a flush List that stands on a pane with room at its sides, as the Runs table: a row's fill has 8px corners and every row has its line below it, a group's last too (`kit.list-flush-rounded`). Rows that run to their container's edge keep `true` |
| `plain` | Rows as `PlainList`'s: no box or lines, rounded rows 4px apart, a regular 15px title over a 14px meta line, rows 72px with a 48px avatar and at least 56px without one (a `wrapTitle` title takes at most two 20px lines and the meta line one; without an avatar a `wrapMeta` line takes two and the row grows, `kit.plain-row-fit`), the muted fill on hover, on keyboard focus and on `current`. A row's `unread` then makes its title semibold, its meta line full colour and ends it with the blue dot or count, under the trailing part when the row has one. A row's `hoverAction` shows over the end of its first line on hover or focus, in a cell of its own that → reaches (`kit.list-plain-action`); with an `icon` it is a 24px icon button in the time's place, its label in its tooltip (`kit.list-plain-action-icon`). Wins over `flush` |
| `chevrons` | Each row opens a page of its own, as History's versions: on a phone each row ends in a 20px `fg-subtle` chevron, hidden from screen readers, and its `trailing` chip starts its meta line. Desktop rows don't change. Not with `columns` |
| `empty` | An [`EmptyState`](#emptystate)'s props, shown in place of the box when there are no rows |
| `loading` | Skeleton rows in place of the rows; see **Loading** below |
| `skeleton` | `{ leading: "icon" \| "avatar", trailing }`: the shape of the rows that are coming |
| `loadingLabel` | What screen readers hear while it loads: "Loading skills". Needed with `loading` |
| `onRetry` | Try again, offered once it has loaded for 10 seconds |
| `columns` | `ListColumn`s in order: one `{ kind: "main" }`, the others `{ kind, key }`. The rows are then `ListColumnsRow`s; see **Columns** below. Not with `dense` |

A row has a `title`, an optional `meta` line (cut with an ellipsis), a 20px `icon` (16px in a
32px `dense` row, as in a Menu item) or a 28px `avatar` (both hidden from screen readers), a
`trailing` chip or value, a `more` button (`{ label, onClick }`, its label naming the row),
`unavailable` (`{ reason }`), `error` (`{ reason, chip }`), `muted`, a title in `fg-muted`
for a finished step, `wrapTitle`, a title that wraps onto more lines instead of being cut, for
one whose end tells rows apart, as Home's "Support reply · run 2ff090", `wrapMeta`, a meta line that
wraps onto a second line and is then cut, for one whose end is what the row is for, as the
Inbox's "… · a person step · Waiting 1 h", `metaEnd`, the meta line's end, never cut, as the
Inbox's " · Waiting 1 h": on one line only the text before it is cut (`kit.list-meta-end`), and `inert`: a click, Enter or Space does nothing and the row has no hover or
press tint, but the arrows still reach it, and Tab enters the List at the first row that isn't
inert. Unlike the Button's, an unavailable row's `reason` is the text itself: the
List draws it in place of the meta line and points `aria-describedby` at it.

A row can also hold `under`, a part under its meta line (a setup step's WaitingLine while it
checks), and `actions` (`{ label, onClick }[]`), text buttons under its text, as a setup step's
Check again, Open Models and Something wrong? (`kit.list-row-actions`). Each action is a cell of
the grid after the main cell, so → reaches it and the List stays one Tab stop; a click on one
doesn't open the row.

```tsx
<List
  label="Models"
  rows={[{ id: "llama", title: "Llama 3", unavailable: { reason: "Still downloading" } }]}
/>;
```

With `empty`, a list with no rows shows the Empty state in place of its box. The heading stays, so
the page doesn't jump when a row arrives, and the Empty state's title is a level below it.

```tsx
<List
  heading={{ name: "Agents" }}
  rows={[]}
  empty={{ title: "No agents yet", description: "Agents do the work.", action: newAgent }}
/>;
```

**Groups.** With `groups`, as the Runs list's days, the List is still one grid and one Tab stop.
Each group is its own box under its heading, which sits in a row of its own that ↑ ↓ Home End pass
over (`kit.list-groups`). A group with no rows isn't drawn, heading and all. When the focused row
goes, the focus goes to the row that took its place, else the one before, never to a heading. Flush and phone lists draw no boxes, and
while a grouped List loads, a heading bar stands above the skeleton.

```tsx
<List label="Runs" groups={[{ id: "2026-11-12", heading: { name: "Today" }, rows: today }]} onOpen={openRun} />;
```

**Open and select.** With both `onOpen` and `selection`, every row starts with a checkbox cell
(44px, 48px on a phone or a touch screen), so a mouse or a finger can select without opening. A
click anywhere in the cell selects and puts focus on the box, and the rest of the row opens. The
box is named "Select classifier.ts", or with the selection's `verb`, "Stage classifier.ts", and is
checked while the row is selected. It's a cell of the grid: ← from the main cell reaches it, Space
toggles it, and the main cell stays the first Tab stop. The main cell's ring goes round the whole
row, checkbox cell included; the box has its own ring. An unavailable row's box is still focusable
but does nothing; an error row's box stays selectable.

```tsx
<List label="Changes" rows={files} onOpen={openDiff} selection={{ ...staged, verb: "Stage" }} />;
```

**Columns.** With `columns`, as the Runs list, each row lays its `cells` out in columns that line
up down the List (`kit.list-columns`). The kind sets the width: `status` 120px (a chip, never cut),
`code` 64px (a short id in `text-code`), `main` the rest and at least 200px (icon, title, `tag` and
meta line), `text` 192px (two lines, then cut) and `time` 96px, right-aligned (the value over its
`detail`). A columned row has `cells` by column `key` (`{ value, detail }`), an outline `tag` after
the title, and a `label`: the sentence screen readers hear in place of the columns. It has no
`trailing`; an error row's chip takes the first `status` column's place. When a row's main cell is
narrower than 800px (`--container-list-wide`, measured on the cell, not the window), or on a phone,
each row stacks its columns on three lines: the title and tag with the `status` chips, the meta
line, then the other columns joined with " · ", where only a `text` column is cut, never the short
id or the time. The List throws unless there is exactly one `main`
column and each other key is used once. While it loads at 800px or more, each skeleton row has a
bar in each column.

A column may have a `name`, "Started by". The List then draws one row of names over its rows, 36px
high in `text-caption` and `fg-subtle` with a line under it, each name at its column's width
(`kit.list-column-names`). The names are for the eye: screen readers hear each row's `label`. They
show only while the rows draw their columns side by side, and not on a phone, while the List loads
or while it has no rows. Don't draw a row of names of your own over a List.

```tsx
<List
  label="Runs"
  columns={[{ kind: "status", key: "status" }, { kind: "code", key: "run" }, { kind: "main" }, { kind: "time", key: "when" }]}
  rows={[{ id: "01jd8q", title: "Support reply", meta: "Waiting for 2 approvals", label: "Run 01jd8q, Support reply, needs you, waiting for 2 approvals. Started at 10:40.", cells: { status: { value: <StatusChip tone="warning">Needs you</StatusChip> }, run: { value: "01jd8q" }, when: { value: "10:40", detail: "took 2 min" } } }]}
  onOpen={openRun}
/>;
```

**Keyboard.** The list is one Tab stop. The up and down arrow keys, Home and End move between
rows; the right arrow key reaches the row's More button and the left one comes back. At the ends
they do nothing, and don't scroll the page. Enter opens the row, Space selects it when the list
allows selection. With Ctrl or ⌘ held, Enter and a click call `onOpenInNewTab`, and do nothing
when there isn't one; with Alt (⌥) held they call `onAltOpen`, as the Agents list shows an agent
in chat, and do nothing without it; with Shift they do nothing. When the focused row is removed, focus
goes to the row that took its place, else the one before. When the last row goes and the list has
`empty`, focus that was in the list moves to the Empty state's title, and focus elsewhere stays
put. It's a `grid`, not a `listbox`, because
rows hold a button.

| State | What shows |
| --- | --- |
| Default | A `surface` fill; 56px with a meta line, 40px without, 32px `dense`; padded 16px |
| Hover | `surface-subtle`, faded in over 120ms. The More button is always there, in `fg-muted` |
| Focus | An inset 2px `accent` ring, which the list's edge can't clip |
| Unavailable | Title and icon `fg-disabled` (`GrayText` in high contrast), avatar at 45%, the reason in `fg-muted`. No hover, a `not-allowed` cursor. Still focusable, but doesn't open |
| Error | The reason in `danger` in place of the meta line, and a `danger` chip. It still opens |
| Selected | `accent-soft` and a 2px `accent` bar at the start (8px from a bordered box's corners), and an outline in high contrast, with the bar 1px in, inside the outline, in forced colours; `aria-selected="true"`. A `current` row, the open one, has the `surface-muted` fill and no bar instead, as a plain List's, with the same outline in high contrast and `aria-current="true"`; a row that is both keeps the selected look. Not "where you are" in the sidebar: that's the shell's `halo-tint` |

**On a phone** the list is `flush` and rows are at least 56px, padded 12px 16px; `dense` rows are
48px, with a 20px icon. The More button is always there at 48px, and
the right edge has one job: a row with a More button puts its chip at the start of the meta line,
before the text. **On a touch screen** at desktop width the More column is wider (52px) and
rows are at least 48px, a `dense` row's icon 20px again. A `dense` list's More button is 28px, so
the button stays clear of the row's lines; its ring overlaps them and isn't clipped.

**Loading.** While `loading` is set, the List shows the shape of the rows that are coming, so the
page doesn't jump when they arrive. For the first 300ms nothing shows, so a fast load doesn't
flash. Then three still skeleton rows show in the real rows' height (56px, at least 64px on a
phone; 72px in a `plain` List, whose `avatar` block is 48px, and 56px there without one), with a leading block and a right bar when `skeleton` asks for them, and a 48px bar in the
heading's place; the heading itself stays for screen readers. The rows are hidden from screen
readers: they're `aria-busy`, and a hidden status line next to them says `loadingLabel`, which a
loading List needs. After 10 seconds "Still loading" and Try again show under the rows; the
skeleton stays. A list with `empty` and no rows still shows the skeleton while it loads. When
loading ends with focus on Try again, focus goes to the first row, or to the Empty state's title.
When loading fails, show the [EmptyState](#emptystate)'s `error` tone in place of the List, never a
skeleton and an error together, and the screen focuses its title.

```tsx
<List
  heading={{ name: "Skills" }}
  rows={skills}
  loading={skills === undefined}
  skeleton={{ leading: "icon" }}
  loadingLabel="Loading skills"
  onRetry={reload}
/>;
```

## Two-pane apps: PlainList, a plain List and ContentHeader

The Messenger and the Inbox share one look (HAL-19192): a list of plain rows on the left, the open
item on the right under a `ContentHeader`.

- **`PlainList` and `PlainRow`** draw a list of buttons, one per row, each a Tab stop: the
  Messenger's chats. A row has a 48px picture (`Avatar size="sidebar"`), a title over one line, a
  time, a violet `flag` dot, an `unread` count or dot, and an `action` shown in place of the time on
  hover or focus. A hovered row is filled `surface-subtle`, a step fainter than the `current` row's
  `surface-muted`, so only the open row looks open.
- **A `plain` `List`** draws the same rows inside the List's grid: one Tab stop, the arrows between
  rows, a heading, loading rows and an Empty state. Use it where the list already is a `List`, as
  the Inbox's Needs you is, so its keyboard and its states stay. Its rows take `unread` too, drawn
  with the same mark as `PlainRow`'s.
- **`ContentHeader`** goes over the open item in both: a 40px picture (`Avatar size="header"`, or
  an item's mark), the title as a level-2 heading over one muted line, and the item's actions.
  It sits over a soft shadow; where the pane under it has its colour, as Code's does, give it
  `edge="hairline"` for a 1px line instead (`kit.content-header-hairline`). A screen that moves the
  focus to the heading passes `headingRef`, and `titleHint` gives the heading a tooltip, such as a
  file's whole path (`kit.content-header-heading-ref`).

Both draw a sidebar's bigger rows (HAL-19735, `kit.plain-row-size`): exactly 72px high, not at
least, with 6px above and below, on a phone too, a 48px picture, a 15px title (`text-reading`) and
a 14px line (`text-body`). Their loading rows have the same shape: give a `plain` List
`skeleton={{ leading: "avatar" }}` and its skeleton rows are 72px with a 48px round block.
The text fits in the 60px between (`kit.plain-row-fit`). In a `plain` List, a row with `wrap`, an `error`, `under` or `actions` may still grow, since its
text or parts aren't cut and would otherwise spill over the next row.
A `PlainRow` without a picture (`picture={null}`), as the Assistant's Recent chats on a phone,
keeps the kit's 56px row instead: at least 56px high with 12px above and below (HAL-19949). A
`plain` List's row without an `avatar`, such as an icon row in Changes, is at least 56px with 6px
above and below, so a title over a meta line is exactly 56px; so are its loading rows without the
avatar block (HAL-20958).

Pick `PlainList` for a new two-pane list with no grid of its own; pick `plain` on a `List` that has
one. The unread and flag dots draw in `CanvasText` in forced colours, so they don't vanish there.

## SetupSteps

The steps of a setup card, as Home's Get set up and the sample's Try the sample (HAL-477 2.2,
first-run 3.3, `kit.setup-steps`). It's a [List](#list) named by `label`, so it keeps the List's
keyboard, focus and phone look. Each step is a 56px row: a 24px circle with its number, outlined
while to do; the title in `text-body-strong` with its `hint` under it; and a chevron at the right
edge while it isn't done. A done step has a filled `success` circle with a tick, its title in
`fg-muted` (not struck through, which reads as "cancelled") and no chevron. Each row is read as its
`label`. `onOpen` gets the steps still to do; a done step's row is `inert`, so it does nothing,
doesn't look pressable, and Tab enters at the first step still to do. The card draws its
"N of 3 done" line.

A step that checks something takes a `check` (first-run-progress 3.1, `kit.setup-steps-check`).
`{ state: "checking", what, since }` turns its circle `running` and puts a WaitingLine under the
hint, counting from `since` (nothing shows before 2 seconds). `{ state: "problem", cause, actions }`
draws an amber "!" in the circle, puts the cause in the hint's place, and the actions under it.
Amber, not red: nothing has run yet. The screen runs the check and stops it at 5 seconds; the row
only draws it. The row keeps its chevron and still opens, and a problem never locks another step.
Say the problem in the step's `label` too ("Step 1 of 3: Connect a model, problem").

A row that's an offer, not a step of a sequence, takes `mark: "plus"` (`kit.setup-steps-mark`), as
Get set up's lone "Add an agent to this folder" row in a code folder without items: its circle keeps
the to-do outline and colours (or `running` while its check runs) and holds the plus icon in place
of a number. A marked step takes no number, so the steps after it still count from 1. A done step's
tick and a check's "!" still win over the mark.

```tsx
const step = {
  id: "model",
  title: "Connect a model",
  hint: "Start Ollama, or add a key for a cloud model.",
  done: false,
  label: "Step 1 of 3: Connect a model, problem",
  check: {
    state: "problem",
    cause: <>Ollama isn't answering at <code>localhost:11434</code>. Start Ollama, or add an API key for a cloud model.</>,
    actions: [
      { label: "Check again", onClick: checkAgain },
      { label: "Open Models", onClick: openModels },
      { label: "Something wrong?", onClick: openCheck },
    ],
  },
};
```

```tsx
<SetupSteps
  label="Try the sample"
  steps={[
    { id: "start", title: "Start a support request", hint: "An invented customer asks for a refund.", done: true, label: "Step 1 of 3: Start a support request, done" },
  ]}
  onOpen={openStep}
/>;
```

## useGridNavigation

The roving focus behind the List, for a `grid` the kit doesn't draw (the Inbox list). Pass each
row's `id` and which of its cells can take focus (a second argument, `{ startColumn, startRow }`,
picks the column and the row that take focus first, by default column 0 of the first row); spread
`gridProps` on the grid and `cell(row, column)` on each focusable element.

```tsx
const grid = useGridNavigation(
  rows.map((row) => ({
    id: row.id,
    cells: row.heading ? [] : [true, row.link !== undefined, true],
  })),
);
```

One cell is in the Tab order. ↑ ↓ move between rows in the same column, ← → between a row's
cells, Home and End to the first and last row. Only ← → (or a click) choose the column: ↓ through a
row without it lands on the nearest cell to its left, and the next row that has it gets it back. Heading rows (no focusable cells) and empty cells
are passed over. Keys from a field inside a cell are left alone. `focusActive()` focuses the cell
in the Tab order, for when the grid takes the place of what had focus.

## SkeletonBar

A still grey bar in the shape of text that is still loading: the List's skeleton rows and the
Side panel's loading lines. No shimmer and no pulse. Hidden from screen readers; the list or
panel says it's loading. A transparent 1px border keeps the bars visible in high contrast, where
the grey fill is dropped.

```tsx
<SkeletonBar kind="avatar" />;
<SkeletonBar kind="title" width="2/5" />;
<SkeletonBar kind="meta" width="7/10" />;
```

| `kind` | Size |
| --- | --- |
| `title` | 10px high, at `width` of its column |
| `meta` | 8px high, at `width` of its column |
| `trailing` | 10px by 80px, for a value or a chip |
| `heading` | 8px by 48px, in a List heading's place |
| `icon` | 20px square |
| `avatar` | 28px and round |
| `sidebar` | 48px and round, a sidebar row's picture |

`width` is one of a fixed set (`1/3`, `2/5`, `1/2`, `3/5`, `2/3`, `7/10`, `full`), never random,
so tests and screenshots stay the same.

## QuestionForm

An agent card's questions as a form: a `fieldset` per question, then **Submit**, off until every
required question is answered. By default Submit follows the questions. Pass `arrange` to place the
two parts yourself: it gets `{ questions, submit }` and returns the layout, so a card can scroll
the questions with Submit pinned below them (requirement `kit.question-form-arrange`). The form
then renders with `display: contents`, so both parts sit in the card's layout.

A question with `allowOther` gets an extra **Other** choice after its options, unless one of its
options is marked `freeText`: that option is then its one written choice, as on Paperclip's cards. While Other, or an
option marked `freeText`, is picked, a **Your answer** field shows under the choices; Submit stays
off while it is blank, and sends what is written as the answer's `text`. The field is marked
required, and screen readers hear it as "Your answer to ‹prompt›", so two such fields on one card
can be told apart. While a blank field is all that keeps Submit off, the line beside Submit reads
"Write your answer to submit." instead of "Answer each question to submit.". A question takes one
written answer, so ticking a second such choice unticks the first (requirement
`kit.question-form-written`).

An option marked `noteRequired`, such as Reject on a Paperclip verdict card, needs a note written
with it. While it is picked, the same field shows under the choices, labelled with the option's
`noteLabel` ("Why are you rejecting this?"), or **Your answer** when it has none; screen readers
hear the label, then the prompt. Submit stays off while the field is blank and sends the note as
the answer's `text`. A note belongs to the option it was written for: once the pick changes which
option needs a note, or leaves none picked, what was written is dropped. Such an option counts as
the question's one written choice (requirement `kit.question-form-note`).

## ChatStart and ChatLoading

Two states of a chat's transcript, for an agent's Try it chat and the Assistant.

```tsx
<ChatStart figure={orb} heading="Chat with Sorter" description="Sorts incoming mail by topic" />;
<ChatLoading label="Loading this chat" onRetry={load} />;
```

`ChatStart` is an empty chat before its first message: the figure (the orb at 64px, hidden from
screen readers), the heading in `text-heading`, and the muted description when there is one.
`ChatLoading` is a chat's first load, on the List's clock: nothing for 300ms, then three still
lines and the status line's label, and after 10 seconds "Still loading" with **Try again**. A chat
already shown in this session opens at once, without it.

## AgentOrb

An agent's character: a round orb in two colours, no face, with the agent's state as a ring.

```tsx
<AgentOrb agentId="triage" colors={agent.colors} size={24} state="think" />
```

`size` is the box: 16 in lists, menus and chips, 24 in a chat header or tab, 64 in an empty chat.
The ring sits inside the box, so nothing moves when it appears. The colours are the agent file's
`character.colors`, else one of the five `--character-*` pairs picked from `agentId`, so one agent
looks the same everywhere. `state` draws the ring: `running` for the working states (`think`
dashed), `warning` for `needs`, `danger` for `error`, `success` for `done`, a thin neutral ring for
`listen`, the orb faded for `sleep`, none for `idle`. The ring is still and the orb is hidden from
screen readers: the feature writes the agent's name and its state words next to it.

## SidePanel

The frame every side panel shares: step details, the assistant, the list of changes. The shell
decides where panels open and how many, applies `w-panel` (360px), maximise and any resizing; the
panel fills what it's given and never sets its own width.

```tsx
<div className="w-panel">
  <SidePanel
    title="Sort the inbox"
    actions={<PanelButtons />}
    footer={<Button size="sm">Run step</Button>}
    onClose={close}
  >
    <StepDetails step={step} />
  </SidePanel>
</div>;
```

| Prop | What it is |
| --- | --- |
| `title` | The heading, `text-section`; focus goes here when the panel opens |
| `label` | The region's name when the title changes (the Assistant passes "Assistant") |
| `actions` | The header's right side, filled by the shell: maximise when allowed, then close |
| `footer` | Actions under a divider, right-aligned `sm` buttons |
| `loading` | What screen readers hear ("Loading Sort the inbox"); the body shows still lines |
| `halo` | The halo wash at the top of the body. The Assistant only |
| `facing` | The side facing the main view, which gets the 1px line: `start` (default), `end` |
| `initialFocus` | A field to focus instead of the title, for a panel you open to type in |
| `onClose` | The phone's Back. On desktop, close is in `actions` and the shell binds Escape |
| `dialogTitleId` | For a panel inside a dialog its title names: the title's id. The panel then draws no region, so its name is read once |

| State | What happens |
| --- | --- |
| Default | 48px header, a body that scrolls on its own (12px 16px), an optional 48px footer |
| Hover | Belongs to the header buttons |
| Focus | Title on open, or `initialFocus` when it's there; back to the opener on close, else `h1` |
| Error | The body holds an `EmptyState` with `tone="error"`; the header keeps working |
| Loading | Still title and meta bar pairs (`SkeletonBar`), `aria-busy`, a status line says why |

It's a `complementary` region (`<aside>`) named by its title, or by `label`. On desktop it's docked:
a 1px line on the side facing the main view, no radius and no shadow. The header is 48px with the
title on one line (ellipsised; the region's name keeps the full text) and the actions 4px apart; the
footer is 48px too, its `sm` buttons 8px apart. The title takes focus and wears the focus ring, as
every heading that takes focus from code does. It opens and closes without motion; the main view
reflows once.

**On a phone** it reads the presentation and becomes a panel sheet: the whole screen, its header
the phone top bar (`--spacing-phone-bar` and the top safe area) with a 48px **Back** at the top
left, the title in `text-heading` on one line, then the actions slot. The footer is a bottom bar
with the bottom safe area. `initialFocus` is ignored there: it would open the keyboard over a
screen you haven't seen yet.

## SidebarFrame and FramedPanel

The framed sidebar the Inbox and Studio share (`kit.framed-sidebar`): the sidebar sits straight on
the window's frame, with no fill or line, and the content sits 8px beside it on a framed panel with
16px corners and a 1px line. `tone` picks the panel's fill: `app` (a focused app's panel, the
default) or `studio` (the page's `surface`). `as="main"` makes the panel the page's `main`; `ref`
points at it.

```tsx
<SidebarFrame sidebar={<nav aria-label="Chats">…</nav>}>
  <FramedPanel as="main" ref={chat}>
    …
  </FramedPanel>
</SidebarFrame>
```

A part that sits beside the panel as a second card takes `framedPanelClass()`, 8px away (`gap-2`).

## Checkbox

A choice that is on or off. It's a native checkbox with its own look, so the browser keeps the
keyboard and screen reader behaviour. Give it words, which are part of its target, or a `label`
when it stands without words, as in a List row.

```tsx
<Checkbox checked={scheduled} onChange={setScheduled}>
  Run on a schedule
</Checkbox>;
<Checkbox label="Select Sorter" checked={selected} onChange={toggleSorter} />;
```

| Prop | What it is |
| --- | --- |
| `checked` | On or off |
| `onChange` | Called with the new value on a click or Space. Not while `unavailable` |
| `indeterminate` | Some, not all: a dash in place of the check, read as "mixed" |
| `unavailable` | `{ reason }`, the `id` of the visible text that says why. No `disabled` prop |
| `children` | Its words: "Run on a schedule". Or `label`, its name when it has no words |
| `tabIndex` | `-1` only inside a grid, which moves focus with the arrow keys |

| State | What shows |
| --- | --- |
| Default | A 16px box, radius 4px, a `border-control` edge on `surface` |
| Hover | The edge turns `fg-muted`, over the box or a label round it |
| Focus | The standard ring round the box |
| Checked | `primary` fill with an `on-primary` check; mixed shows a dash |
| Unavailable | 45% (60% for more contrast), an `fg-disabled` edge, `GrayText` in high contrast. Focusable; keeps its value |
| Error | In a Field with an error: a `danger` edge, `aria-invalid` and the Field's error line |
| High contrast | A checked or mixed box fills `Highlight` with a `HighlightText` mark (`checkbox-forced`) |

**On a phone or a touch screen** the box stays 16px, and a checkbox with words is at least 48px
high, words included. A box without words takes taps in a 48px square round it (`hit-touch`).

**With words** it follows the Radio's rule, so the two match side by side: the box sits on the
first line of its words, where it stays when they wrap, and on a phone the words are 16px on 24px
lines.

**Unavailable** means clicks and Space change nothing, so a mixed box stays mixed too.

**In a Field** a checkbox with words is named by its words alone: the Field's label stays above it
as a heading, and the box takes the Field's error or hint line. A box without words takes the
Field's label as its name.

## Switch

A setting that is on or off and applies at once. It's a native checkbox with `role="switch"`, so
the browser keeps the keyboard and screen reader behaviour. Give it its sentence, which is part of
its target, or a `label` when it stands without words.

```tsx
<Switch checked={summary} onChange={setSummary}>
  Send a summary every morning
</Switch>;
<Switch label="Turn on Sorter" checked={on} onChange={setOn} />;
```

| Prop | What it is |
| --- | --- |
| `checked` | On or off |
| `onChange` | Called with the new value on a click or Space. Not while `unavailable` |
| `unavailable` | `{ reason }`, the `id` of the visible text that says why. No `disabled` prop |
| `children` | Its sentence: "Send a summary every morning". Or `label`, its name |

| State | What shows |
| --- | --- |
| Off | A 32×18 `surface-muted` track with a `border-control` edge, a 14px `on-primary` thumb at the start |
| On | A `primary` track, the thumb at the end. It jumps; it doesn't slide |
| Hover | An off track's edge turns `fg-muted`, an on track `primary-hover`, over the switch or its sentence |
| Focus | The standard ring round the track |
| Unavailable | 45% (60% for more contrast), `GrayText` in high contrast. Focusable; keeps its value |
| Error | In a Field with an error: the Field's error line under it, which describes it |
| High contrast | A `CanvasText` thumb; an on track fills `Highlight` with a `HighlightText` thumb (`switch-forced`) |

**The row.** The sentence comes first and the switch sits at the end of a row of at most 360px, so
it stays near its words. On a phone the row is the full width, and on a phone or a touch screen
it's at least 48px high, sentence included. A switch without words takes taps in a 48px square
round it (`hit-touch`).

**A failed save** puts the old value back. Outside a modal Dialog the screen says so with a toast;
inside one (Settings), where toasts wait, the Switch sits in a Field and the screen sets the
Field's `error` until the next change, and announces it.

## Slider

A value picked along a range that applies at once: Appearance's panel opacity. It's a native
range input drawn by the kit (`slider`, in `slider.css`), so the browser keeps the keyboard and
screen reader behaviour. Put it in a Field, whose label names it.

```tsx
<Field label="Panel opacity">
  <Slider
    min={10}
    max={100}
    step={5}
    value={opacity}
    onChange={setOpacity}
    onCommit={saveOpacity}
    format={(v) => `${v}%`}
  />
</Field>;
```

| Prop | What it is |
| --- | --- |
| `min`, `max`, `step` | The range; `step` is 1 unless given |
| `value` | Where the thumb is |
| `onChange` | Called with every value while it moves. Pass it back as `value`, or it won't move |
| `onCommit` | Called to save: once when a drag lets go, and on every key step |
| `format` | The value as shown to the right and as its `aria-valuetext`: `(v) => v + "%"` |
| `unavailable` | `{ reason }`, the `id` of the visible text that says why. No `disabled` prop |

| State | What shows |
| --- | --- |
| Default | A 6px track: `surface-muted` with a `border-control` edge, `primary` with no edge up to the thumb |
| Thumb | A 16px `primary` circle in a 2px `surface-raised` ring; the value 12px right, tabular, at least 4ch wide |
| Hover | The thumb turns `primary-hover`, also while pressed |
| Focus | The standard focus ring round the thumb, in place of its ring |
| Unavailable | 45% (60% for more contrast), `GrayText` in high contrast. Focusable; keeps its value; no hover; drags and keys do nothing |
| Error | In a Field with an error: the Field's error line under it, which describes it |
| High contrast | A `CanvasText` edge round the track; the filled part and the thumb `Highlight` |

**Saving.** A drag shows each value at once through `onChange` and saves once, when you let go.
The arrow keys, Page Up and Down, Home and End save on every step, because each one is a pick.
A held key is one pick: its repeats move the thumb but wait, and it saves once when let go, or
when focus leaves first. Held at an end, it moves nothing and saves nothing.
Both come from the browser's own `change` event. **A failed save** puts the thumb back: pass the
old `value`. Outside a modal Dialog the screen says so with a toast; inside one (Settings) it sets
the Field's `error`, as for the Switch.

**On a phone** the control is 48px high, so the whole height is the hit area; the track and thumb
stay 6px and 16px, with no grab area round the thumb, so no track shows past its round ends. Keep
it 16px from the screen edges (the page's inset does), out of Android's back-gesture area.

**Browsers.** The desktop webviews are Chromium and WebKit, which have no pseudo-element for the
filled part, so the track paints it as a gradient up to the thumb's centre, from the 0 to 1
`--slider-ratio` the Slider sets.
Served Studio can open in Firefox, which gets `::-moz-range-progress`.

## RadioGroup

One choice out of a few, shown all at once: how agents look things up, the ways to connect. For a
long list, use a Select. A `role="radiogroup"` of native radios, so Tab reaches the group once,
the arrow keys move the choice and Space picks. Put it in a Field: the Field's label names the
group and its hint or error sits under it. When the options have notes, give the Field
`hintAbove`, so the hint sits under the label and isn't read as the last option's.

```tsx
<Field label="Connect with" error={connectError}>
  <RadioGroup
    value={way}
    onChange={setWay}
    options={[
      { value: "address", label: "Web address", field: <Input value={address} onChange={…} /> },
      { value: "command", label: "Local command", note: "Runs a program on this computer." },
      { value: "docker", label: "Docker image", note: "Needs Docker.", unavailable: true },
    ]}
  />
</Field>;
```

| Prop | What it is |
| --- | --- |
| `options` | `{ value, label, note?, field?, unavailable? }` for each choice |
| `value` | The picked option's value, or `null` while none is picked |
| `onChange` | Called with the value the user picks |
| `label` | Its name outside a Field. In a Field the Field's label names the group |

An option's **`note`** is a line under its label in `fg-subtle`: what it means, or why it can't be
picked. An **`unavailable`** option needs one. Its **`field`** shows under its label, 24px in, only
while it's picked; the screen keeps what was typed in the others. A radio is named by its label's
words alone and described by its note, so a screen reader reads the note once.

| State | What shows |
| --- | --- |
| Default | A 16px circle with a `border-control` edge on `surface`, 2px down to line up with the label's first line |
| Picked | A 5px `primary` ring round an `on-primary` centre |
| Hover | An empty edge turns `fg-muted`, a ring `primary-hover`, over the circle or its label |
| Focus | The standard ring round the circle |
| Unavailable | Circle and words at 45% (60% for more contrast), the note at full strength. Listed; the arrows skip it |
| Error | In a Field with an error and nothing picked: a `danger` edge on every circle and the Field's error line |
| High contrast | A picked circle's ring in `Highlight` (`radio-forced`); an unavailable one `GrayText` |

Options are 8px apart, 12px while the picked option shows a field. **On a phone or a touch
screen** every option is at least 48px high, label included, and the options are 0px apart,
because the rows' height gives the space.

**Unavailable is native `disabled` here**, the one exception to 23 A1 in the kit, because the
arrow keys must skip the option. Its reason is always its note, which describes it.

**Saving at once** (Knowledge's lookup mode): the group shows the `value` it's given, so a screen
that puts the old value back after a failed save shows the old choice. The screen says so with a
toast, or with the Field's `error` in a modal Dialog, as for the Switch.

## Kbd

A keyboard shortcut in a menu, the command palette or a tooltip: one box per key.

```tsx
<Kbd keys={["Ctrl", "K"]} />;
```

The shell passes "Ctrl" or "⌘" for the platform. Not interactive, and hidden on a phone, where
there's no keyboard to press it on.

It's hidden from screen readers as well, or a menu item would be named "New tab CtrlT". The control
names the shortcut instead, from the same keys: `keyShortcutsLabel(["Ctrl", "T"])` is
`"Control+T"`, for `aria-keyshortcuts`.

```tsx
<button aria-keyshortcuts={keyShortcutsLabel(keys)}>
  New tab <Kbd keys={keys} />
</button>;
```

## ViewOnlyLine and LineFrame

`ViewOnlyLine` is the one line that says a page can't be changed on a phone: a 16px eye in
`fg-muted`, then the page's own sentence in `text-small` `fg-muted`. Put it first in the page's
content, under the tabs or the top bar, at most once per page, and not again in the sheets the page
opens. The sentence is the screen's and is never shortened; it wraps. It has no action, isn't
dismissible and isn't live: a calm fact, read in order. The rest of the page shows its values as
text, with no greyed-out controls.

```tsx
<ViewOnlyLine>View only on a phone. Edit this workflow on a computer.</ViewOnlyLine>;
```

It's drawn on `LineFrame`, the frame of a plain line at the top of a page: padding 8px 16px, at
least 48px high, a 1px `border` line below, no fill, and a 16px icon top-aligned with the first line
of `text-small` text. A feature's own line (the Changes feature's sharing strip) uses the frame
with its own icon; `muted` puts the icon and the text in `fg-muted`.

```tsx
<LineFrame icon={<ShareIcon />}>Shared with your team.</LineFrame>;
<LineFrame icon={<LinkIcon />} action={{ label: "Turn on", onClick: turnOn }}>
  Sharing is off for this workspace.
</LineFrame>;
```

An `action` (`{ label, onClick }`) is a text button at the right of the line: `accent-text`,
weight 500, no padding, underlined on hover, with a 48px hit area on touch. The text and the action wrap as
one group, so at 200% text the action goes under the text, starting where the text starts. The
line keeps its frame.

## WaitingLine

`WaitingLine` is the one line Studio shows wherever it waits: a still dot in `running`, what it
waits for, the time waited, the reason when Studio knows it, and its ways out. Mount it when the
wait starts and keep it until the wait ends; it draws nothing before 2 seconds, so a quick wait
never flashes, and the reason joins at 10 seconds. The time reads "14 s", and "2:10" from a minute.
It's never a bar: Studio doesn't know how long the wait will be.

```tsx
function ModelWait({ since }: { since: Date }) {
  const waitedMs = useWaitedMs(since); // draws this component again every second
  return (
    <WaitingLine
      placement="banner"
      waitedMs={waitedMs}
      what="Waiting for Ollama on this computer"
      reason="It loads the model first, so the start is slow."
    />
  );
}
```

- **Say what, not "please wait".** `what` names the thing: the provider for a cloud key ("Waiting
  for Anthropic"), the model and "on this computer" for a local one, the harness for an agent that
  runs one. An address only for a server on this computer, as code (`localhost:11434`).
- **One line per wait.** An escalation (20 s, 60 s) changes `what`, `reason` and `actions` on the
  same line; it never adds a second notice.
- **Placement**: `inline` stands on its own in a page's flow (Welcome); `row` sits in a row's text
  column, 4px under its hint (a setup row); `banner` is a box on `surface-muted` above a page's
  content (the run page).
- **Actions** are text buttons under the text, as on the LineFrame: **Something wrong?** after 10
  seconds, **Pick another model** at the last escalation. Cancel or Stop stays where the user
  started the wait.
- **Keep room** with `keepRoomFor={{ reasons, actions }}` when the wait's later sentences and ways
  out are known from the start, as on Welcome: the line is as high as the tallest of them from the
  moment it shows, at any width, so a later reason or **Something wrong?** moves nothing. The words
  it keeps room for are drawn unseen, outside the status region, so nobody hears them.
- **Screen readers** hear what it waits for and the reason when the line appears and when they
  change, never the counting time: the time sits outside its status region. Call `useWaitedMs` in a
  small component of its own, as above, so only the line draws again each second.
- The dot never pulses: nothing in the Studio moves on its own but the busy spinner, so reduced
  motion has nothing to stop.

## NoteLines

`NoteLines` shows calm facts at the end of a section, such as a provider's notes after a run's
steps: one line per note, a 16px info mark and the sentence in `text-small` `fg-muted`, 4px apart,
inset 16px so the mark lines up with a List's row icons. There's no box, fill or status colour, so
it reads as a fact, not a warning; use a `Callout` when the user should act. It has no action, isn't
dismissible and isn't live. A note is plain text, never shortened, and wraps under itself. Escape a
note from outside Halonic with `escapeHidden` from `@halonicjs/std` first, as the run view does.
With no notes it renders nothing and leaves no gap.

```tsx
<NoteLines label="Notes on this run" notes={providerNotes(log)} />;
```

## MiddleCut

`MiddleCut` shows a folder on one caption line. When it's too long its middle is cut, so its end,
which tells folders apart, stays: `~/work/projects/Cust…/Q3 Renewals`. The end is at most its
last 24 characters, starting on a whole folder name when it can. The cut start always keeps 2em, its
first letter and a whole "…", so it never reads as the parent folder `..`; a folder short enough to
keep whole has no start. When the end alone is wider than its row, as at 400% zoom, it wraps
between folder names first and never draws past the row (WCAG 1.4.10 Reflow).

```tsx
const folderId = useId();
<button type="button" aria-label="Workspace: Acme" aria-describedby={folderId}>
  <MiddleCut id={folderId} text={workspace.folder} />
</button>;
```

Its text is the whole folder, so a row named by something else can be described by it with
`aria-describedby` on its `id`, as the workspace switcher is. `textClassName` sets the line's type
and colour, `text-caption` `fg-subtle` by default. `middleCutAt(text)` says where the cut falls.

A path shown whole on a line that wraps, such as a proposal's change, follows the same rule with
`breakableAtSeparators(text)`: it allows a break before each "/" or "\", so the line wraps between
folder names before it wraps inside one. Keep `wrap-break-word` on the line for a single name that
is still too long.

## LongText and TextSheet

A long text field: Description, Instructions, an agent step's text. Put it in a `Field` like any
control.

```tsx
<Field label="Instructions" hint="What the agent does." error={instructionsError}>
  <LongText
    value={instructions}
    placeholder="Add instructions"
    onChange={save}
    onSheetDone={(opened) => {
      if (opened !== instructions) {
        toasts.show({
          tone: "info",
          title: "Updated the instructions of Mail triage",
          action: { label: "Undo", onClick: () => save(opened) },
        });
      }
    }}
  />
</Field>;
```

- **On desktop** it's the kit's `TextArea`.
- **On a phone** the text isn't typed in the page (component specs 3). The field is a button
  drawn as the phone Input: the text folded after 8 lines and a 20px chevron. Its name is the
  Field's label and its text is its description. With a Field error the edge is `danger`, so an
  empty required field shows on the page, not only in the sheet. The error is read as part of the
  button's description; the button isn't `aria-invalid`, which a button doesn't support.
- Pressing it opens the **text sheet**. The sheet has the label as its title and **Done** at the
  right, with no Close, because it cancels nothing. Then come the Field's hint, its error, and
  one borderless textarea that fills the screen down to the keyboard. It saves as you type
  through `onChange`. Done and Android back close it and call `onSheetDone` with the text it
  opened with. **The toast with Undo is the screen's:** a phone has no Ctrl Z.
- While the Field has an error, Done and back don't close the sheet: focus moves into the text,
  so the error is read. A failed save (`saveError`) is a danger Callout above the text, and Done
  still closes.
- Inside a form sheet (a `form` Dialog on a phone) a long field stays a real `TextArea`, so a sheet
  of typing never opens over another.

`TextSheet` is exported on its own too, for a screen that opens one without the folded field.

## Menu

A short list of actions that opens from a button: a row's ⋮ More button, the title bar, a sidebar
or window-tab menu. Pass the button as `trigger` and spread the props it gets on it: they name the
menu and let the browser open it. Divide groups with `"divider"`.

```tsx
<Menu
  trigger={(props) => (
    <Button {...props} variant="ghost" icon={<MoreIcon />} label="More actions for Sorter" />
  )}
  entries={[
    { id: "open", label: "Open", keys: ["Ctrl", "O"], onSelect: open },
    { id: "rename", label: "Rename…", onSelect: rename },
    "divider",
    { id: "delete", label: "Delete agent", danger: true, onSelect: remove },
  ]}
/>;
```

| Prop | What it is |
| --- | --- |
| `trigger` | Renders the button that opens it; a kit `Button` takes every prop it gets |
| `entries` | Items and `"divider"`s. An item has `id`, `label` and `onSelect`, and optionally |
|  | `icon`, `keys`, `danger`, `disabled`, `unavailable: { reason }` or `checked` |
|  | and `attention` (the needs-you dot and its words), `detail` and `detailCut` |
| `description` | Optional: a sentence that explains the menu, shown above the items |
| `align` | `start` (the default) lines up with the trigger's left edge, `end` its right |

| State | What shows |
| --- | --- |
| Default | `surface`, radius 16px, `shadow-2` (its 1px hairline is the edge; a transparent border for forced colours), 4px padding, at least 180px wide and never wider than the window less 8px each side; 32px items with a 12px radius and 12px at the sides; a leading icon draws 18px in a 20px box in `fg-muted`; dividers inset 8px |
| Hover and active | The item under the pointer or the keyboard has focus and the `surface-muted` fill; no ring |
| Danger | `danger` text, always last, below a divider |
| Disabled | `fg-disabled`; still listed, but the arrow keys and type-to-find skip it |
| Unavailable | Label and icon at 45%, its reason underneath at full strength; in the arrow order, no Enter |
| Error | None: an action that fails reports through a toast |

It's a native `popover`, so it sits on top of everything and closes on an outside click. The kit
places it 4px below the trigger, above it when there's no room, and 8px from the window's edges
(`src/popover/place-popover.ts`; CSS anchor positioning isn't reliable in every webview yet). It
fades in over 120ms. Opened by the keyboard, focus starts on the first item. Opened by the mouse,
focus goes to the menu itself and no item is filled until the pointer is on one; when the pointer
leaves the menu, the fill clears. The arrows, Home, End and typed letters move focus; Enter, Space
or a click picks an item; Escape and Tab close the menu. Focus goes back to the
trigger before `onSelect` runs, so a Dialog the item opens returns focus there.

A shortcut shows as a Kbd and is named with `aria-keyshortcuts`. An `unavailable` item's reason is
the item's description.

An item with `checked` is one choice of several, a `menuitemradio` with `aria-checked`: `true` on
the current one, which shows a 16px `accent` check at the right, `false` on the others. The filter
chips' picker uses it on desktop, where a phone opens the picker sheet.

An item with a `detail` has a second line under its label in `text-caption` `fg-subtle`, such as
the folder under a workspace's name. It's the item's description, not part of its name. It ends
in "…"; with `detailCut: "middle"` it's cut in the middle instead, with [`MiddleCut`](#middlecut),
so a folder's end stays.

An item with `attention` waits for someone, as a window tab can: it shows the still 6px `warning`
dot at the right, kept in forced colours, and its words follow the label in the item's name,
"Support reply, needs you". The narrow window's list of open tabs uses it.

A `description` is a sentence that explains the menu, such as the sample chip's "Runs on the
built-in test model, with scripted replies. No key, no cost." It's the first row, in `text-small`
`fg-muted`, padded 8px 8px 6px, at most 300px wide and wrapping, with a divider under it. It isn't
an item: it has no role and can't take focus, so the arrows and type-to-find pass it by. The menu's
`aria-describedby` points at it, so a screen reader reads it once when the menu opens. It never
holds a link or a button: anything you can click is an item below it.

**On a phone and under a coarse pointer** items are 48px with a 20px icon, and an unavailable
item has 12px of padding above and below. On a phone shortcuts are
hidden. It stays a popover menu, not a sheet.

### ContextMenu

The same menu for a right-click, Shift F10 or the Menu key on something that isn't a button, such
as a window tab. The screen listens for those and sets `target`; the menu is open while it's set
and calls `onClose` when it closes by itself (Escape, Tab, a pick or an outside click). Its
`label` names it, such as the tab's title.

```tsx
const [target, setTarget] = useState<ContextMenuTarget>();

<div
  role="tab"
  onContextMenu={(event) => {
    event.preventDefault();
    setTarget({ element: event.currentTarget, at: { x: event.clientX, y: event.clientY } });
  }}
/>;
<ContextMenu
  label="Support reply"
  entries={entries}
  target={target}
  onClose={() => setTarget(undefined)}
/>;
```

With a point (`at`, a right-click) the menu opens there and the focus goes to the menu itself, as
when the mouse opens a Menu. Without one (Shift F10, the Menu key) it opens 4px below the element,
or below `anchor` when the target has one, and the focus goes to its first usable item. A rail
entry uses `anchor` so the menu sits under the entry's name instead of over it. Escape and Tab give the focus back to the element; a
pick gives it back before `onSelect` runs, so an item that removes the element (Close) can move the
focus on. A right-click on the open menu doesn't open the browser's own menu over it.

Setting `target` back to `undefined` closes the menu without calling `onClose`, which is for the
menu's own closing. Placement is the Menu's: the menu stays 8px inside the window's edges and
opens above when there's no room below. A menu opened from the keyboard follows its element (or
anchor) when the window resizes or something scrolls; one opened at a point stays where the click was.

## HeaderBadge

The badge in the title bar's header slot, at its right end before Saved and the Assistant button:
the **sample chip** or the **trust badge**. It's a real button drawn as the neutral Status chip, so
it reads as a state but can be clicked. The slot holds one at a time; the trust badge wins.

```tsx
<HeaderBadge
  as="menu"
  description="Runs on the built-in test model, with scripted replies. No key, no cost."
  entries={[
    { id: "real", label: "Use a real model…", onSelect: useRealModel },
    { id: "remove", label: "Remove the sample", onSelect: removeSample },
  ]}
  onOpenSheet={openSampleSheet}
>
  Sample answers
</HeaderBadge>;

<HeaderBadge as="button" action="Review" onClick={openTrustCheck}>
  Not trusted yet
</HeaderBadge>;
```

| Prop | What it is |
| --- | --- |
| `as` | `menu`: opens a Menu. `button`: does one thing, such as opening the trust check |
| `children` | The words: "Sample answers", "Not trusted yet" |
| `description` | `menu` only: the Menu's description line |
| `entries` | `menu` only: the Menu's items |
| `onOpenSheet` | `menu` only: on a phone, opens the panel sheet with the same line and items |
| `action` | `button` only: where it leads, after a middle dot in `accent-text`: "Review" |
| `label` | `button` only: its name, when it isn't "words. action" ("Not trusted yet. Review") |
| `onClick` | `button` only |

| State | What shows |
| --- | --- |
| Default | 24px high, radius 4px, `surface-muted`, `text-caption` 500 in `fg-muted`, 14px icon, 6px gap |
| Hover | Fill `border`, text `fg` |
| Focus | The standard focus ring |
| Open (menu only) | A 2px `accent` ring while its Menu is open; not the focus ring, which is in the Menu |
| Disabled, error | None: a badge that can't do anything isn't shown |

It's **always neutral**, never `warning`, even for "Not trusted yet". The sample chip has the info
icon and a trailing chevron, `aria-haspopup="menu"` and `aria-expanded`, and opens its Menu lined
up with its right edge, 4px below. The trust badge has a dashed ring ("not decided yet") and no
chevron or `aria-haspopup`: it opens the trust check, not a menu. The whole badge is the target.
With more contrast its edge is `border-control`; in high contrast the see-through edge shows.

`headerBadgeMenuClasses` is the sample chip's look for another Menu trigger that is drawn as a
header badge, with its own words and chevron: the shell's "3 open tabs ▾" in a narrow window.

**On a phone** it sits on its own 48px line, which the shell puts under the workspace row in More,
with a 48px hit area; at large text it wraps instead of being cut. There the trust badge opens
Settings › Trust, so the feature passes `label="Not trusted yet. Open trust settings"`. The sample
chip calls `onOpenSheet` instead of opening a Menu: the panel sheet is a page on the shell's stack,
so the shell opens it.

The shell fills that page with **`HeaderBadgeSheet`**, given the badge's words as its `title`, the
same `description` and `entries`, and `onClose` for Back:

```tsx
<HeaderBadgeSheet
  title="Sample answers"
  description="Runs on the built-in test model, with scripted replies. No key, no cost."
  entries={sampleEntries}
  onClose={back}
/>;
```

`note` is one more sentence in `text-body` after the description, for a badge whose phone sheet only
says something: the sample chip's sheet passes `entries={[]}` and the note, and no list is drawn.

It's a `SidePanel` panel sheet. The description is its first body line, in the Menu's type; the
items follow as 48px link rows, edge to edge, a `border` line under each and a chevron at the right,
danger items last. Dividers fall away. A tap calls the item's `onSelect`; a disabled or unavailable
item stays listed and does nothing, an unavailable one with its reason under its label.

A screen with no page stack to put the sheet on, such as More in a desktop window as narrow as a
phone, mounts **`HeaderBadgeSheetDialog`** instead, with the same props. It shows the sheet over the
whole window in a `<dialog>` opened with `showModal()`, so everything behind it is inert and Tab
never reaches a control hidden under it (WCAG 2.4.11). The title names the dialog, and the panel
inside draws no region of its own, so a screen reader reads the name once. Focus moves to the
title, Escape calls `onClose`, and unmounting it closes it and gives focus back to the opener.

## Tooltip

A short label for a control: an icon button's name, a disabled control's reason, a shortcut.
Spread the props `children` gets on the control: they link it to the tooltip.

```tsx
<Tooltip text="New tab" keys={["Ctrl", "T"]} isName>
  {(props) => <Button {...props} variant="ghost" icon={<PlusIcon />} label="New tab" />}
</Tooltip>;
```

| Prop | What it is |
| --- | --- |
| `text` | A few words. Never anything you click |
| `keys` | The control's shortcut, shown after the words and set as its `aria-keyshortcuts` |
| `isName` | The text is the control's name, as on an icon button: it doesn't describe it too |
| `visualOnly` | Screen readers already hear the text another way: it doesn't describe the control, and they skip it |
| `showIf` | Asked each time it would show; it stays hidden when this says no |
| `side` | `beside` puts it 4px after the control, centred on it top to bottom, for a column such as the rail. Below by default |
| `children` | Renders the control; a kit `Button` takes every prop it gets |

| State | What shows |
| --- | --- |
| Hidden | Nothing |
| Shown | `fg` fill, `surface` text (so it inverts in dark mode), `text-caption`, radius 8px, ≤240px |
| Shortcut | The keys 8px after the words, `font-mono`, 6px apart, without the Kbd's box |

It shows after 500ms of hover or at once on keyboard focus, and hides on leave, blur or Escape;
that Escape goes no further, so a Dialog round it stays open. A press hides it too, and it doesn't
show again until the pointer has left the control and come back. It's a `popover="manual"`,
centred under the control by the same helper as the Menu, never native `title`.

The control is described by the tooltip (`aria-describedby`), after an unavailable reason. When
the tooltip only repeats the control's name, as on an icon button, set `isName`: the Tooltip can't
tell by itself, and a screen reader would otherwise read the name twice. The shortcut stays.

An unavailable `Button` has a tooltip of its own, with its reason's first line. While it has one,
a Tooltip round it stays hidden, so only the reason shows; once the button is available again, the
Tooltip shows as before.

The control is wrapped in an `inline-flex` span, which gets the pointer and focus events. Where a
Button has to stretch as a flex or grid child, give it a Tooltip only if the span may stay its
size; icon buttons are fine.

**Without the wrapper:** where a span round the control would break the layout, as in a row of
tabs that shrink together, `useTooltip` gives the same tooltip as parts. Spread `anchor` (the ref
and the pointer, focus and key handlers) and `trigger` on the control and render `popover` beside
it. A handler the control has of its own calls the matching one in `anchor` too.

```tsx
const { anchor, trigger, popover } = useTooltip({ text: "Workflows / Support reply" });
return (
  <>
    <div role="tab" {...anchor} {...trigger}>Support reply</div>
    {popover}
  </>
);
```

**Only sometimes:** `showIf` is asked each time the tooltip would show, so a title's tooltip can
show only while the title is cut with "…":
`showIf: () => title.current !== null && title.current.scrollWidth > title.current.clientWidth`.

**On touch** it never shows, not even on a long press, so what it says must be reachable another
way: the icon button's name, a hint under a disabled control. Focus from an external keyboard still
shows it.

## FilterChips

A row of chips that filters a list (component specs 15.7), on both sizes. It wraps onto a second
line and never scrolls sideways: when a row gets too full, the answer is a picker chip, not a
scrolling row.

```tsx
// One-of, a radio group: the hub filter, when it's the page's only filter.
<FilterChips
  label="Hub"
  options={[
    { value: "all", label: "All" },
    { value: "acme", label: "acme" },
  ]}
  value={hub}
  onChange={setHub}
/>;

// On/off, toggle buttons with aria-pressed: Runs' Test runs.
<FilterChips
  label="Filters"
  toggles={[{ label: "Test runs", pressed: testRuns, onChange: setTestRuns }]}
/>;
```

- Off is an unfilled pill with a `border` edge and `fg-muted` text. On is `accent-soft` with
  `accent-text` and a **12px check** before the label, so on and off differ in shape too (23 A11).
  Both are 14px at 600, so the words don't widen when a chip turns on.
- 32px, with a 48px hit area on a phone or a touch screen. 16px between wrapped lines keeps two
  lines' hit areas apart.
- One-of chips are native radios that share a name: one Tab stop, the arrow keys move the choice.
  The row shows the `value` it's given, so a screen that puts the old filter back shows it.
- A one-of option can carry a `count`: `{ value: 1, tone: "danger", name: "1 problem" }` shows the
  kit's count chip after the label (`accent` by default), and screen readers hear "Connectors,
  1 problem" instead of the bare number. On an on or hovered chip the count's fill turns opaque,
  as a counter on a tab does, so it keeps 4.5:1. Picker options take no count.
- An `unavailable` toggle stays focusable, keeps its state in `fg-disabled`, ignores presses and
  points at the `id` of the visible hint that says why.
- With one hub, the feature hides the hub filter; the kit doesn't decide that.
- The row has 16px sides of its own. On a page whose padding already lines up its title and
  content, pass `flush` so the chips start where they do (the collection page).

- A **picker chip** ("Hub: All hubs ⌄") goes in a row with other filters, on both sizes: Runs, and
  Search's In and Hub. Picker chips come before the on/off chips. With nothing picked it's the off
  chip with the `all` words; with a value picked, the on chip with that value and no check, since
  the changed word shows the state. Long values end in an ellipsis at 160px.
- It's a button named by its label and its words ("Hub: acme"). On desktop it opens a Menu of radio
  items, on a phone the picker sheet titled with the label, the same switch the Select makes. The
  `all` option comes first; a pick calls `onChange` with the value, or `undefined` for all, and
  focus goes back to the chip. Closing the sheet keeps the value.

```tsx
<FilterChips
  label="Filters"
  pickers={[{ label: "Hub", all: "All hubs", options: hubs, value: hub, onChange: setHub }]}
  toggles={[{ label: "Test runs", pressed: testRuns, onChange: setTestRuns }]}
/>;
```

### FilterChip

One chip of the row, for a row a screen lays out itself because it needs more than `FilterChips`
gives: the Inbox's project line, which stays on one line and puts the projects that don't fit
behind "+2". It draws the same pill, so the two can't drift apart. Use `FilterChips` wherever its
rows do the job; a hand-drawn chip is never the answer.

```tsx
<FilterChip label="All" name="All projects" pressed={all} count={waiting} onClick={showAll} />
<FilterChip label="acme" pressed={picked} leading={<ProjectDot />} trailing={picked ? <CloseIcon /> : undefined} narrows onClick={pick} />
<Menu trigger={(props) => <FilterChip label="+2" name="2 more projects" menu={props} />} entries={entries} />
```

| Prop | What it is |
| --- | --- |
| `label` | The chip's words. They end in an ellipsis at 160px. |
| `name` | Its name for screen readers when the words alone don't say enough: "All projects" for "All". A count's name is read after it: "All projects, 7 waiting". |
| `pressed` | On or off, for a chip that toggles: it gets `aria-pressed` and, when on, the on look. Leave it out for a chip that opens a menu, which always has the off look. |
| `onClick` | Called when the user presses the chip. |
| `leading` | A mark before the words that says what the chip stands for: a project's 8px colour dot. It sits in a 12px box and isn't read. |
| `trailing` | A 12px icon after the words: the × on a picked chip that a press takes off. With one, the on chip has no check, since the icon already makes on and off differ in shape (23 A11). |
| `count` | A count after the words, as on a one-of chip. |
| `narrows` | In a row that doesn't wrap, the chip may get narrower than its words. Off by default: the chip keeps its width. |
| `menu` | The trigger props a `Menu` hands out, for a chip that opens that menu. |

The row is the screen's own: a `fieldset` with a name, 8px between chips, and the kit's 8px 16px
padding.

## Field

A label, a control and a line under it: the hint, or the error in its place. The Field gives the
control its `id`, `aria-describedby`, `aria-invalid` and `aria-required`, so a screen never wires
them by hand.

```tsx
<Field label="Name" hint="Shown in the sidebar." error={nameError} required>
  <Input value={name} onChange={(event) => setName(event.target.value)} />
</Field>;
```

| Prop | What it is |
| --- | --- |
| `label` | Always there, above the control, in `text-caption` `fg-muted` |
| `hideLabel` | Hides the label from sight only. Just for a search in a toolbar |
| `hint` | A short line under the control in `fg-subtle` |
| `error` | A sentence that says what to do: "Give the agent a name." Replaces the hint |
| `required` | Writes "Required" after the label in `fg-subtle`. No asterisk |
| `prefix` | `{ symbol, name }`: a currency outside the box, such as "€", "in euros" |
| `hintAbove` | Puts the hint (or the error) between the label and the control. For a RadioGroup whose options have notes |

Screen readers hear "required" once, from the control's `aria-required`: the visible word is
hidden from them.

The error line is `danger` with the 16px alert icon, so the colour is never the only sign. A
control of your own can read the Field through `useFieldControl()`.

**An error that appears after you leave the field** (a value checked on blur) would go unread,
because focus is already on the next control. So when a Field's error appears or changes while
focus is outside it, the Field announces "Label: error" once, politely. While focus is inside, the
screen reader reads the error as the control's description, so a form that moves focus to the
field hears it once. The error line itself is never a live region. The shell connects this once,
at its root; without a provider, a Field says nothing:

```tsx
<FieldAnnounceProvider announce={(text) => announcer.announce(text)}>
  <App />
</FieldAnnounceProvider>;
```

**An error that appears after a pause in typing** shows under a control that still has focus, and
NVDA and JAWS don't re-read a description that changes under focus. A Field that checks its value
on a pause sets `announceWhileFocused`: it then announces a new error once wherever focus is. The
same error isn't read again when focus leaves, and clearing it says nothing:

```tsx
<Field label="Model call limit" error={limit.error} announceWhileFocused>
  <Input
    value={limit.value}
    onChange={(event) => limit.onChange(event.target.value)}
    onBlur={limit.flush}
  />
</Field>
```

A `prefix` puts its symbol in `text-body` `fg-muted` 8px before the box, centred on it, and
tapping it focuses the control. Screen readers skip the symbol and hear its `name` after the
label: "Per run, in euros". The hint and the error still start at the Field's left edge, under
the symbol. Pass both parts: the symbol from `Intl.NumberFormat(…).formatToParts`, the name from
the message catalogue. The Field never guesses the name, because the currency can change.

```tsx
<Field label="Per run" prefix={{ symbol: "€", name: "in euros" }}>
  <Input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
</Field>;
```

## FormRows

Side-label rows for a wide item page (a Skill or a Connector): the label in a 168px column on the
left, the value 16px after it, a 1px `border` line between rows. Every Field inside `FormRows`
takes `layout="side"` from it, so a screen never writes the prop.

```tsx
<FormRows>
  <Field label="Name" hint="Shown in the sidebar." error={nameError} required>
    <Input value={name} onChange={(event) => setName(event.target.value)} />
  </Field>
  <Field label="Instructions" wide>
    <TextArea value={instructions} onChange={(event) => setInstructions(event.target.value)} />
  </Field>
  <Field label="Used by" align="text">
    <p>Support bot, Inbox triage</p>
  </Field>
</FormRows>;
```

| Prop | What it is |
| --- | --- |
| `inCard` (FormRows) | A routine card's rows: a 120px label column, 12px gaps and no lines |
| `layout` (Field) | `"side"` for one side-label Field outside FormRows; `"stack"` to opt one out |
| `align` (Field) | `"text"` when the value is text, not a control: the label isn't moved down |
| `wide` (Field) | Drops the value column's 560px limit, for long text such as Instructions |

The label is `text-small`, weight 500, `fg-muted`, 6px down so it sits on a 32px control's text
line. The hint or error sits under the value, not under the label, and an error never colours the
label or the row. A Switch or a RadioGroup goes in the value column; the label is the setting's or
the group's name.

**When it falls back:** each Field is its own container query. Side by side only while the row is
at least 46.5rem wide (28rem in a card); narrower, and always on a phone, every Field is label over
value, as above. The limit is in `rem`, so larger text falls back too. Nothing reads the window
width.

## Input

A one-line text field.

```tsx
<Input aria-label="Search agents" leadingIcon={<SearchIcon />} trailing={clearButton} />;
```

| State | What shows |
| --- | --- |
| Default | `surface` fill, a `border-control` edge, the placeholder in `fg-subtle` |
| Hover | The edge turns `fg-muted` |
| Focus | An `accent` edge and a 3px `accent-soft` ring (`focus-field`), while the text has focus |
| Disabled | `surface-subtle` fill, a `border` edge, the text in `fg-disabled`, cursor `not-allowed` |
| Error | A `danger` edge, and a `danger-soft` ring with focus; the sentence comes from the Field |
| Read-only | Like the default on `surface-subtle`, with no hover; the text stays selectable |

`Input` takes `size` (`md` 32px or `sm` 28px), a 16px `leadingIcon` and a `trailing` button (a
`sm` ghost icon `Button`, such as Clear). A button inside the box keeps the general focus ring, so
you can tell it from the text. A press anywhere in the box, padding and icon included, puts the
caret in the text; a press on the trailing button doesn't.

**Prompt look.** `look="prompt"` is only for a box where you type to start something with an
agent, such as the Messenger's chat search (requirement `kit.prompt-look`, HAL-19142): a 40px pill
with 24px corners, the `border-prompt` edge, the `surface-prompt` fill (6% white over the panel in
dark) and the `shadow-prompt` shadow. With focus the edge turns `accent` and the shadow deepens
(`focus-prompt`), with no 3px ring. Its edge is softer than a field's 3:1 on purpose: the
placeholder and the shadow mark the box. Under More contrast it takes the field's 3:1 edge
(`border-control`), as every edge does. Its text is 15px, as in every prompt box, and a search
in it hides the browser's own clear button, since the box carries its own Esc. Form fields, such
as Settings, keep the default look. On a `TextArea`, `look="prompt"` draws the chat's message box instead: the new design's
pill (see the `ChatComposer` row), with round buttons in `leading` and `trailing`; only the
`ChatComposer` uses it. Those `soft` buttons fill with
`surface-soft`: `surface-muted` in light, 8% white in dark, so they stay a step above the box.

**Width.** The box fills its column (`width="full"`, the default). For a small number, such as a
turn limit or a count, use `width="short"`: the box fits about 6 characters of its text
(`input-short`, 6ch, measured in the text's own 14px or 16px) plus its padding, and is never
narrower than the 48px touch target. A wide box suggests a long value and leaves the hint and the
error far from it.

```tsx
<Field label="Turn limit" hint="1 to 200" error={turnLimitError}>
  <Input width="short" inputMode="numeric" value={turnLimit} onChange={…} />
</Field>
```

**Keys.** Enter submits its form, **except while an input method is composing**: the Enter that
picks a Japanese or Chinese word must never send. `Input` and `TextArea` don't pass a composing
Enter to your `onKeyDown`; a key handler on any other element uses the same check,
`isComposing(event)`, because WebKit ends a composition with an Enter whose `isComposing` is false.

**On a phone** the box is at least 48px high, with 12px padding and 16px text
(`text-input-touch`), so the browser doesn't zoom in. The trailing button keeps its `sm` look with
a 48px hit area, so the box stays 48px. **On a touch screen** at desktop width the box is 40px,
like the Buttons beside it, and the text is 16px too.

**The leading button.** Instead of a `leadingIcon`, the box can start with a small button: the
colour field's swatch, which opens its popover. The type takes one or the other, never both.

```tsx
<Field label="First colour" error={hexError}>
  <Input
    value={hex}
    onChange={(event) => setHex(event.target.value)}
    leadingButton={{
      label: `Choose the first colour, now ${lastGood}`,
      onClick: openPopover,
      expanded: popoverOpen,
      controls: "first-colour-popover",
      children: <Swatch colour={lastGood} />,
    }}
  />
</Field>;
```

| `leadingButton` | What it is |
| --- | --- |
| `label` | Its name, with the feature's verb and the value read with it |
| `onClick` | Called on a click, Enter or Space. The text doesn't take focus |
| `children` | The glyph, 16px at most, drawn by the feature; hidden from screen readers |
| `expanded` | Whether what it opens is open; adds `aria-haspopup="dialog"`. Leave it out if it opens nothing |
| `controls` | The `id` of what it opens, set as `aria-controls` while it's open |

The kit draws the slot, the hit area and the focus; the feature draws what's inside. The hit area
is 24px square, 4px from the box's left edge, and the text starts 8px after it (36px in). On a
phone it's the 48px square at the left of the box, over its edge, and the text starts at 56px. The button has the
general focus ring, and the box's `accent` edge shows only while the text has focus, so you can
always tell which of the two you're on. It has no fill of its own: a hover is the box's. While the
Input is disabled or read-only, the button is disabled too, its glyph at 45%.

## ColourPopover

What a colour field's swatch button opens: preset swatches as a radio group and a hex Input
under them. There's no hidden `<input type="color">`: whether WebKitGTK opens one from the
keyboard depends on its version. The screen owns `open` and the colour; the words are its own.

```tsx
<ColourPopover
  id="first-colour"
  open={open}
  opener={swatchButton}
  onClose={() => setOpen(false)}
  label="Choose the first colour"
  presets={[{ value: "#3B8BFF", name: "Blue" }, …]}
  value={first}
  onChange={setFirst}
  presetsLabel="Presets"
  hexLabel="Hex colour"
  hexError="Use six digits, like #3B8BFF."
/>;
```

| Prop | What it is |
| --- | --- |
| `id` | For the opener's `aria-controls` |
| `open`, `onClose` | Shown while `open`. `onClose` on Escape, a press outside or focus leaving it |
| `opener` | A ref to the button that opens it; it lines up with the box the button is in |
| `label` | Its name, in the feature's verb |
| `presets` | `{ value, name }` for each colour, four to a row |
| `value`, `onChange` | The last good colour; `onChange` with a pick or a typed six-digit hex |
| `presetsLabel`, `hexLabel`, `hexError` | The heading over the presets, the hex field's label, and what it says when the text isn't a colour |

| State | What shows |
| --- | --- |
| Open | 4px under the field's box, 244px, `surface-raised`, radius 12px, `shadow-2`, padding 12px |
| Swatch | 24px, its colour, a 1px `border-control` edge; `fg-muted` edge on hover |
| Picked | A 2px `accent` ring with a 2px gap and a 14px check: white on a dark colour, ink on a light one |
| Focus | The standard ring with a `surface-raised` gap; the arrows move the pick, as in a radio group |
| Typed hex | Applies as soon as it's six digits; a colour that isn't a preset leaves none picked |
| Hex error | Nothing changes; leaving the field or Enter shows `hexError` under it |
| More contrast | The popover's edge turns `border-control` |
| High contrast | Swatches keep their colour and a `CanvasText` edge; the pick and focus are `Highlight` |

**Focus.** It opens with focus on the picked preset, or the first. Escape closes it and gives
focus back to the button. A press outside closes it; a press on its button doesn't, so the
button's own click opens or closes it (a `manual` popover: the browser's light dismiss would
close it on the press and the click would open it again). Tab past the hex field closes it too,
and so does Shift+Tab back onto the button. On a focused, picked swatch the focus ring takes the
place of the pick's ring, and the check still shows the pick.

Two presets may name the same colour; both are picked when it's the current one.

**On a phone** it's still a popover, like the Menu, the screen's width less 8px each side, and
each swatch is a 48px target round its 24px square.

`parseHex(text)` reads six hex digits, with or without `#`, and gives `#RRGGBB` or `null`, so
the screen checks a saved colour the same way.

## TextArea

A text field of several lines, in the Input's box and states. It grows with its text up to
`maxRows` lines (5 unless you say otherwise), then scrolls inside.

```tsx
<Field label="Notes">
  <TextArea value={notes} onChange={(event) => setNotes(event.target.value)} maxRows={8} />
</Field>;
```

**Keys.** Enter adds a line. Ctrl Enter (⌘ Enter on macOS) submits its form only with
`submitOnCtrlEnter`, which the forms in component specs 23 A8 turn on: Create version, Start a
run, Ask for changes and a request's message. Otherwise, and outside a form, it goes to your
`onKeyDown`, as other keys do. While an input method is composing, Enter does neither. No key
approves, rejects or deletes.

The limit is `max-h-rows` in `theme-utilities.css`: lines in `lh`, after a px fallback from the
line-height token for an engine without that unit.

**On a phone** it's at least 48px high, with 16px text. Long text on a phone page (Instructions,
Description) opens the text sheet instead; that comes with the Sheet.

## Select

Pick one value from a list: a model, a hub. On desktop it's the native `<select>`, so the keyboard
and screen readers work as they do everywhere, in the Input's box with a chevron at the end.
Options use the system's list. Put it in a Field, which names it and puts its hint or error under
it.

```tsx
<Field label="Model" error={modelError}>
  <Select options={models} value={model} onChange={setModel} placeholder="Choose a model" />
</Field>;
```

| Prop | What it is |
| --- | --- |
| `options` | `{ value, label, disabled?, reason? }` in list order. A `disabled` one is grey |
| `value` | The picked value |
| `onChange` | Called with the new value as soon as the user picks it |
| `placeholder` | Shown while `value` isn't in `options`: "Choose a model". It can't be picked |
| `size` | `md` 32px (the default) or `sm` 28px. 48px on a phone, 40px on a touch screen |
| `emptyText` | The phone's picker sheet with no options: what's missing and where to add it |
| `ref` | The control you focus: the `<select>`, or the picker button on a phone |

| State | What shows |
| --- | --- |
| Default | The Input's box, the value in `fg`, a 16px `fg-muted` chevron with 32px of room |
| Hover | The edge turns `fg-muted` |
| Focus | An `accent` edge and a 3px `accent-soft` ring (`focus-field`) |
| Disabled | `surface-subtle` fill, a `border` edge, the value in `fg-disabled`, cursor `not-allowed` |
| Error | A `danger` edge; typically the placeholder in `fg-subtle`, for a value that's gone |

There's no read-only Select: a native select has none, and a view-only page shows the value as
text. A list with icons, descriptions or search is a different component, not a Select.

**On a phone** (the `phone` presentation) the Select is a **picker button** instead, never the
browser's menu: 48px high with 16px text and a 20px chevron, like the phone Input and the folded
LongText. It's named by the
Field's label and then the value, so a screen reader hears "Model, Sonnet", and the label points at
it. It's the only control rendered; with a `name`, a hidden input carries the value for a form that
posts, except while the Select is unavailable, as a disabled select isn't posted. The button opens the **PickerSheet** titled with the label (`aria-haspopup="dialog"`). A pick
is saved at once and closes it, Close keeps the value, and either way focus goes back to the button.
A `disabled` option is listed and can't be picked, with its `reason` under it ("Only models
Claude Code can use"); the desktop's native list has no room for a reason. With no options, the
sheet shows `emptyText` instead: "No models yet. Add a provider in Settings." A Field error shows
as the `danger` edge and reaches screen readers through the button's description, since a button can't be `aria-invalid`.

## CopyButton

A button for a value the user types somewhere else, such as an app name in Google Cloud Console.
It copies the text and says "Copied" in place for two seconds (`COPIED_FOR_MS`).

```tsx
<CopyButton text="Halonic (own app)" label="Copy the app name" />;
```

| Prop | What it is |
| --- | --- |
| `text` | The text to copy. Plain text only: never a secret (below) |
| `label` | The name screen readers hear, saying what it copies: "Copy the app name" |

| State | What shows |
| --- | --- |
| Ready | The secondary button at the small size (28px; 48px on a phone), saying "Copy" |
| Copied | "Copied" in place, with no change in width. Screen readers hear "Copied" through a status region next to the button, which is always there |
| Failed | The button still says "Copy". A caption under the row says "Couldn't copy. Select the text and copy it yourself." |
| Hover, focus | A `surface-subtle` fill on hover; the standard focus ring |

**Where it goes.** Beside what it copies, in a wrapping flex row. The button and its caption have
no box of their own, so they join that row: the caption goes on the line under the whole row, at
its full width, and stays one or two lines on a phone.

```tsx
<div className="flex flex-wrap items-start gap-x-2 gap-y-1">
  <code>studio serve --port 4310</code>
  <CopyButton text="studio serve --port 4310" label="Copy the command" />
</div>;
```

**How it copies.** `navigator.clipboard` first. Without a secure context (a phone on plain http)
it falls back to selecting the text in a hidden text box and running the browser's copy command.
`copyText(text)` copies the same way for a part outside the kit, and resolves `true` or `false`.

**Never a secret.** A secret field holds its value as a `SecretText`, not a string. `text` takes
only a `string`, so passing a secret is a type error, and the button throws if one gets through a
cast. A `SecretText` turned into text by accident shows `[secret]`; only the request that saves it
calls `reveal()`.

## ClipboardProvider and ToastStoreProvider

Two services the shell sets at its root, so a kit part can copy and confirm without the screen
passing anything. The CommandBox uses both.

```tsx
<ClipboardProvider writeClipboard={(text) => desktop.writeClipboard(text)}>
  <ToastStoreProvider store={toasts}>
    <App />
    <ToastRegion store={toasts} />
  </ToastStoreProvider>
</ClipboardProvider>;
```

| Provider | What it gives |
| --- | --- |
| `ClipboardProvider` | How to copy: Tauri's clipboard. Resolves `true` or `false`, no throw |
| `ToastStoreProvider` | The window's toast store, the one its `ToastRegion` shows |

Without a `ClipboardProvider`, parts copy with `navigator.clipboard`, which needs a secure
context, and fall back to the browser's copy command for a phone that reaches the computer over
plain http. Without a `ToastStoreProvider`, a part has no toasts and says what happened itself.

A part outside the kit that copies or toasts the same way reads them with `useWriteClipboard()`
and `useToastStore()` (which is `null` without a provider), such as the shell's Copy details.

A part at the bottom of a page that toasts must never cover, such as the Messenger's message
box, calls `useToastClearOf(ref)`: on desktop, while it's mounted, shown toasts sit 8px above it
(`kit.toast-clear-of-box`). On a phone the region keeps its own place.

A Dialog also gives the parts inside it its own polite region, because toasts wait while a
dialog is open: a part says "Copied" there instead.

## CommandBox

A command to copy and run on your computer: Trust's `halonic trust …`, the serve key block.

```tsx
<CommandBox command="halonic trust ~/work/acme" />;
```

The command is `font-mono` `text-small` on `surface-muted`, radius 4px, padding 6px 8px. A long
path wraps anywhere and never scrolls sideways, and one click selects the whole command. The
ghost icon button next to it is named "Copy command" and keeps that name after copying; on a
phone it's 48px.

It confirms with a "Copied" toast. If copying fails, the command is left selected and the toast
says "Couldn't copy. Select the command and copy it." Inside a Dialog, where toasts wait until it
closes, it says the same through the Dialog's polite region instead, shows a check in place of its
icon until the button loses focus, and shows a failure under the box. The screen passes nothing
for any of this: it copies through the `ClipboardProvider` and toasts through the
`ToastStoreProvider` (above). With neither a toast store nor a Dialog round it, it says the
outcome in a status line of its own.

## ExternalLink

A link to a page outside Studio, such as a Google Cloud Console page. Its text says where it goes
("Audience page", never "click here"); the kit adds ↗ after it, and screen readers also hear
"(opens in your browser)".

```tsx
<ExternalLink href="https://console.cloud.google.com/auth/audience">Audience page</ExternalLink>;
```

A left or middle click calls the **`openExternal` service** with the address and cancels the link's
own navigation, so Studio never leaves its page. The address stays on the link, so "Copy link
address" still works. A right click is left to the browser. Only `http` and `https` addresses are
allowed: anything else throws, because addresses are often built from what the user typed.
Code that decides whether to draw a link at all asks `isWebAddress(href)`, the same rule, so it
never draws one that throws.

**An address from a request.** "Sign in with Google" gets its address from the host's start
route, so `href` can be a function that returns a promise. Then `onError` is required, because the
request can fail. The link is a button that looks the same, since there's no address to put on a
link yet. A click asks for the address and passes it to `openExternal` at once, still pending;
further clicks are ignored until it settles (`aria-busy`). An address that isn't `http` or
`https` goes to `onError` too.

```tsx
<ExternalLink href={() => startSignIn(account)} onError={showError}>
  Sign in with Google
</ExternalLink>;
```

**The service.** The shell provides it once, at the root of the app. It gets the address or a
promise of one, and is called inside the click, before anything is awaited. The desktop app waits
for the address and hands it to the system browser:

```tsx
<OpenExternalProvider openExternal={async (address) => desktop.openInSystemBrowser(await address)}>
  <App />
</OpenExternalProvider>;
```

**Sign-in pages.** A feature opens a page where the person signs in, such as a Paperclip approval
page or a Google consent page, with `useOpenSignIn()` instead of `useOpenExternal()`
(`kit.open-sign-in`), and passes the origin of the service it signs in to, such as
`openSignIn(page, "https://paperclip.acme.test")`. The provider's optional `openSignIn` opens it:
on Windows the desktop app opens it as a small window of the user's own browser, centred on
Studio, only when the page is on exactly that origin. Without `openSignIn`,
a sign-in page opens with `openExternal`, as every other page.

Without a provider, the link uses `openInNewTab`. A known address opens in a new tab with
`noopener` and `noreferrer`. For a pending address the tab has to open inside the click, or the
browser blocks it as a popup: it opens empty at once, its handle back to Studio is cut, and it
gets the address when it arrives. If the request fails, the tab is closed again. Unlike a known
address, that tab is sent Studio's origin as its referrer, because Studio's page navigates it.

The promise `openExternal` returns rejects only when a pending address fails; that goes to
`onError`. For a known address there's nobody to tell, so the shell reports its own errors.

| State | What shows |
| --- | --- |
| Default | `accent-text`, like every inline link, underlined in a softer line (`accent-text` at 50%) |
| Hover | The underline in full `accent-text` |
| Focus | The standard focus ring |
| High contrast | The system's link colour (`LinkText`), still underlined |
| Phone, touch screen | Still inline, with a 48px tap area drawn round it (`hit-touch`), so the line it sits on keeps its height |

## WindowBar and Window

The thin header bar of a file view, shared with the `window` on halonic.dev so the site and the
Studio look like one product (theme proposal, HAL-1687). It shows the file name or the run in small
mono text, with optional `sm` ghost buttons on the right. There are no window dots.

```tsx
<WindowBar title="workflows/review.yaml" actions={copyPath} />;
```

At the top of a pane, use `WindowBar` on its own: the pane already has its border lines. For a
file or a run's steps inside a page, `Window` puts the same bar in a bordered `surface` frame with
a 12px radius, named by its title. It adds no padding, so its content sets its own.

```tsx
<Window title="workflows/review.yaml">
  <pre tabIndex={0} className="overflow-x-auto p-4 font-mono text-code focus-ring-inset">
    …
  </pre>
</Window>;
```

The window clips its content to its rounded corners, so content wider than the window scrolls
itself: give it `overflow-x-auto`, and `tabIndex={0}` so a keyboard user can focus it and scroll
with the arrow keys. Biome flags `tabIndex` on a `<pre>` (`noNoninteractiveTabindex`), so add a
`biome-ignore` with that reason, as the states page does. Its focus ring is `focus-ring-inset`,
which stays inside the clip. The bar isn't clipped, so the focus ring of an action in it shows in
full, also in high-contrast mode.

Each `Window` is a region landmark named by its title (with an empty title it's unnamed), so
screen-reader users can jump to it. Use one or a few per page.

The site's code windows are always dark; the Studio's follow light and dark mode, like the rest of
the app. A long title wraps instead of being cut off, so the bar grows a line in a narrow pane.

## IconTile

One of our 20px line icons on a 40px halo tile, the same tile halonic.dev puts next to a feature
or a product. It's decoration, hidden from screen readers: the words next to it say the same.

```tsx
<IconTile>
  <FileIcon />
</IconTile>;
```

The Empty state keeps its own tile, a `surface` one with a shadow, because it sits on the halo
wash, where a halo-tinted tile would disappear.

## RailButton

One app in the icon rail on the window's left edge: its 24px drawing in a 40px circle, the name as
a tooltip beside it, and a count badge at the circle's top end. The rail lays the buttons out and
draws the travelling point of light; this is one button.

```tsx
<RailButton
  label="Messenger"
  icon={(selected) => <MessengerIcon selected={selected} />}
  selected={app === "messenger"}
  onSelect={() => open("messenger")}
  count={{ value: 2, name: "2 unread" }}
/>;
```

| State | What shows |
| --- | --- |
| Rest | The resting drawing, no circle |
| Hover | `surface-muted` circle, the drawing at 110% in 180ms |
| Pressed | The same circle, the drawing at 90% in 60ms |
| Selected | `aria-current="page"`, the circle and the selected drawing; it doesn't scale |
| Picked, no page | With `current="true"`: `aria-current="true"` and the same look as Selected, for an app picked that opened no page |
| Focus | The focus ring round the circle |
| Count | A 20px `accent` badge 3px above and 5px beyond the circle, ringed in `canvas`; read after the name |

With `href` it's a link that never follows its address: a click still calls `onSelect`. With
`onOpenInNewTab`, a Ctrl-click (⌘-click) or a middle click calls it in place of `onSelect`
(`kit.rail-button-new-tab`), and so does Ctrl Enter (⌘ Enter) on the focused button
(`kit.rail-button-new-tab-key`); without it a Ctrl-click or Ctrl Enter selects and a middle click
does nothing. A plain Enter selects. The address is never followed, a middle click included. Under
reduced motion the circle still fills, and nothing scales.

A count above 99 shows as "99+"; screen readers still hear the whole count.

## SearchField

The search over a two-pane app's list: a 40px round `surface-muted` pill with the glass at its
start, named by its `label`, which the empty field also shows. While its text has focus it turns
`surface` with a 2px `accent` ring inside its edge. An Enter that picks a word in an input method
doesn't reach your handler. A form's own fields keep `Input`.

```tsx
<SearchField label="Search chats" value={term} onChange={(event) => setTerm(event.target.value)} />;
```

With a filter on, name it in the label: "Search unread chats".

## PlaceIcon

The icon of a sidebar place, named by the place's key: `home`, `inbox`, `agents`, `workflows`,
`routines`, `library`, `runs` and `changes`. The outline shows by default; `filled` draws the place
where you are. A filled icon keeps the outline's shape and cuts its inner details out (the inbox's
tray, the clock's hands), so it reads on the halo tint and in forced colours. It draws in the text
colour and fills its box, so the caller sizes and colours it. It's hidden from screen readers,
because the place's name says the same.

```tsx
<span className="size-icon-md text-accent">
  <PlaceIcon name="inbox" filled />
</span>;
```

## TimeStamp

When something happened, at the end of a list row's name line (`kit.time-stamp`): "09:41" today,
"Yesterday", the weekday within the last week ("Mon"), "26 Nov" this year, else "26/11/2025".
Hovering shows the full date and time. Rows under a day heading (Runs, Source control) keep the
plain time of day, since the heading already names the day. It's small muted text with tabular
figures that never wraps, so the name beside it is cut first. An invalid date shows nothing. Give
every row of one list the same `now`, so they all read against one moment.

```tsx
<TimeStamp at={new Date(chat.sentAt)} now={now} />;
```

It's always English, the language of the Studio's words, written the way the region writes it, so
one line never mixes languages: en-US reads "9:41 AM" and "Nov 26", de-DE reads "09:41", "Mon" and
"26 Nov". A region with no English of its own reads as en-GB. It follows the window's
`FormatLocaleProvider`, which Studio's window and the Inbox's and Messenger's windows set from the
format chosen in Settings → Formats, else from the system's region format (the browser's language
when served); pass `locale` to override it. `shortTime(at, now, locale)` and `fullTime(at, locale)`
give the same text as strings, `followedFormat(chosen, region)` the window's tag, and `formatTag`
turns a system tag such as `en_GB.UTF-8` into `en-GB`.

## Toast and ToastRegion

The result of something you did or something that finished in the background: "Agent saved",
"Run failed". A toast reports and goes; a message that stays in its place is a Callout. The kit
has a plain store with no knowledge of the shell, which wraps it as its `toasts` service, and the
region that shows it. The shell places the region once, in a `position: relative` wrapper round
its content area (on a phone, round the scroll area), so toasts never cover the status bar or the
bar at the bottom.

```tsx
const toasts = createToastStore();
toasts.show({ tone: "success", title: "Agent saved" });
toasts.show({
  tone: "info",
  title: "Run moved to Archive",
  action: { label: "Undo", onClick: undo },
});
<ToastRegion store={toasts} />;
```

| Store method | What it does |
| --- | --- |
| `show(message)` | Adds `{ tone, title, text?, action? }` at the bottom; returns its id |
| `close(id)` | Takes it away at once, with no fade |
| `focus()` | Focus to the newest toast's first button. The shell binds F6 to it |
| `list()`, `subscribe` | Every toast, oldest first, and a listener for changes |

Bottom right, 16px in, 360px wide (`w-toast`), 8px apart, newest at the bottom, at
`--layer-toast`. A card is `surface-raised`, 16px radius, `shadow-2`, 16px padding on the left: the tone's icon,
the title, one line in `fg-muted`, up to two actions as 32px pills on a `surface-soft` fill on the
title line (which stays 20px high; two actions share their own row under the text instead, side by
side, `action` first), and a close button named "Close" and the title. Tones are those of
the Status chip: `success`, `info` (accent), `running`, `warning`, `danger`. Only the icon carries
the tone; the box is the same for all. It fades in and out in 120ms; nothing slides. In forced
colours a transparent outline becomes its edge.

| State | What happens |
| --- | --- |
| Default | `success` and `info` close after 5s, 10s with an action. `running` and `warning` stay |
| Hover | No change in look; the timer pauses. A finger on it pauses it too |
| Focus | The action and close button take the ring; the timer pauses. Pressing the action closes it |
| Error | `danger`: `role="alert"`, stays until closed. The other tones are `role="status"` |
| Many | On desktop at most three; a fourth closes the oldest |

**While a kit Dialog is open,** everything outside it is inert, so toasts wait and show when it
closes; their timers wait too. They're in the page, visually hidden, from the moment they arrive.
A problem with what you're doing in the dialog goes in the dialog (a Field error or a Callout),
never in a toast.

**When the focused toast closes,** focus goes to the newest toast left, else back to where it was
before F6 while that place is still in the page, else (focus came by Tab or a click, or that place
is gone) to the shown page's `h1`, never the body.

**On a phone** the region spans the width less 16px each side, 8px above the bar at the bottom.
One toast shows at a time and the rest wait in order. If that toast would cover the element
that has focus (at 400 % zoom, often the button that made it), it sits at the top instead, 8px
under the top bar, until it closes; if it would cover it there too, it stays at the bottom. The close button is
48px, set into the padding so the toast isn't taller. The text and the action are one wrapping
group, so a long action ("Sign in with Google") goes under the text and lines up with it, while
"Undo" stays beside it.

## Other exports

The icons `AddReactionIcon` (a smiling face with a + at its top right, the Messenger's "Add a
reaction" button, drawn like the place icons), `AlertIcon`, `BackIcon`, `ForwardIcon`, `HandIcon` (an open raised palm, the agent map's
"asks first" hand, drawn like the place icons), `HelpIcon` (a circled ?, the sidebar's Help row,
drawn like the place icons), `InfoIcon`, `LaptopIcon` (a screen on a base, the phone's paired computers), `MaximiseIcon` (⤢), `RefreshIcon`
(a circle arrow, the ↻ of a plugin card), `RestoreIcon` (the restore mark), `SettingsIcon` (a gear, the sidebar's Settings row, drawn like
the place icons), `ShieldIcon` (the sandbox's shield) and `WarningIcon` are outline icons in `currentColor`, hidden from screen readers; the slot
they sit in gives them their size. `SparkIcon` (a four-point star, the ✦ of the title bar's
Assistant button) is the same but filled; it replaces the text character, which Inter lacks.
`useOpenExternal()` reads the `openExternal` service in force, and `placeIconNames` lists the
names a `PlaceIcon` knows. `inlineLinkClasses` is the inline link style (accent text, underlined: a
softer line at rest so a link in a sentence isn't told by colour alone, a full one on hover, and the link colour in high contrast, also on a button), for a button that must look like a link, such as Welcome's **Copy details**. `standaloneLinkClasses` is the same style for a link on a line of its own, such as a row in a list: on a phone its box is 48px high, so a list of them keeps the phone's row height. `packageName` is `"@halonicjs/studio-kit"`. The timings and counts the
components share are exported, so a test reads them instead of copying the number:

| Export | Value | What it is |
| --- | --- | --- |
| `CALLOUT_FILES_SHOWN` | 3 | Files a Callout names before "and N more" |
| `COMMAND_COPIED` | "Copied" | What a CommandBox says once the command is on the clipboard |
| `COMMAND_NOT_COPIED` | a message | What it says when neither way of copying worked |
| `SKELETON_AFTER_MS` | 300 | A loading List waits this long before it shows its skeleton |
| `STILL_LOADING_AFTER_MS` | 10000 | After this the List says it's still loading, with Try again |
| `TOASTS_SHOWN` | 3 | Toasts on screen at once on desktop |
| `TOAST_CLOSES_AFTER_MS` | 5000 | A success or info toast stays this long |
| `TOAST_WITH_ACTION_CLOSES_AFTER_MS` | 10000 | The same, when it has an action |
| `TOOLTIP_DELAY_MS` | 500 | How long the pointer rests before a Tooltip shows |

## Testing a component

Components are React. Their tests check the rendered markup, ARIA and clicks in jsdom, not
pixels. A component test starts with `// @vitest-environment jsdom` (the token tests read files and
stay in Node) and renders with the helper in `src/test/render.tsx`:

```tsx
// @vitest-environment jsdom
import { click, render } from "../test/render.tsx";

const { container } = render(<Button>Save</Button>);
await click(container.querySelector("button") as HTMLButtonElement);
```

jsdom has no layout, so a class name can pass while the part is drawn wrong: the phone tab bar's
6px running dot was drawn 20px wide, over its icon. When a part's size or place is the point, add an
end-to-end test in `e2e/`, which measures it in a real Chromium and WebKit on a page in `e2e/pages`
built with the kit's real CSS and Inter (`e2e/phone-tab-bar.spec.ts`, `e2e/card-head.spec.ts`). Only
CI runs these, in its `e2e` job (`pnpm e2e`).
