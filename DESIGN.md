# DESIGN.md - MatrixVTT visual system

The visual source of truth. `PRODUCT.md` covers who the product serves and how
it should feel; this file covers what things look like and which tokens to use.
When this file and a component disagree, the component is the bug.

North star: **"The Player's Almanac."** Quiet, bookish chrome; the tactical map
and the words on a handout are the loudest things on screen, never the toolbar.

## Two looks

`src/ui/look.js` picks one of two shells. **Table** is the default. **Classic**
is the earlier interface, behind Settings > Look; High Contrast and Nondescript
always open it. Everything below applies to both looks unless a section names
one. "The Table look" lists what Table changes. Classic stays as it is: a change
made for Table must not alter it.

## Themes and the token contract

Dark-default, four themes from one `--color-*` contract: Dark, Light, High
Contrast, Nondescript. Each theme is one file under `src/themes/`; `dark.css` is
the fallback for both bare `:root` and `:root[data-theme="dark"]`. Never hardcode
a hex, `rgb()`, or a literal color name (`white`, `black`) in a component; every
color must resolve through a token so all four themes and the a11y themes track.

Layout tokens (theme-independent, in `src/styles.css`):

- Type sizes: `--font-size-xs` (12px) … `--font-size-xl` (20px).
- Radii: `--border-radius-sm` (2px), `-md` (3px), `-lg` (4px). Corners are sharp.
- Spacing: `--space-2xs` (2px) … `--space-4xl` (24px). Use these for
  margin/padding/gap; never inline raw px for spacing.
- Stacking: `--z-base` … `--z-toast`. Use these, not raw `z-index` integers.

Color tokens (per theme, e.g. `src/themes/dark.css`):

- Surfaces: `--color-background-primary | -secondary | -tertiary`, plus
  `--color-background-hover` and the tinted `--color-background-{info,success,warning,danger}`.
- Ink: `--color-text-primary | -secondary | -tertiary`, `--color-text-inverse`,
  and semantic `--color-text-{info,success,warning,danger}`.
- Borders: `--color-border-primary | -secondary | -tertiary` (neutral hairlines),
  plus `--color-border-{info,success,warning,danger}`.
- Focus: `--color-focus`. Map: `--color-map-bg`, `--color-map-floor`.

### The rationed accent (Table Blue)

There is exactly one accent: Table Blue (`#5BB8E8` dark, `#1565C0` light),
exposed as the semantic trio `--color-text-info` / `--color-border-info` /
`--color-background-info` and mirrored by `--color-focus`.

Use it **only** for what is live, selected, focused, or the single primary action
in a flow. Forbidden as decoration, as a fill behind static text, or as a
gradient. Never introduce a second competing accent.

Canonical usage for a "selected / active / live" state:

- ink → `--color-text-info`
- border → `--color-border-info`
- tint fill → `--color-background-info`
- focus ring → `--color-focus`

`--color-primary` and `--color-accent` are legacy aliases of `--color-text-info`;
`--color-border` aliases `--color-border-primary`. **Prefer the specific
`*-info` / `*-primary` border tokens** in new work so selected-state styling is
uniform across sibling components. The `.dbt--active` treatment (blue ink on a
blue tint with a blue hairline) is the standard "this is on" pattern.

### Status is never color-alone

Green / amber / red (`--color-*-success | -warning | -danger`) carry status only,
and never by color alone. Pair every status hue with an icon, label, or shape so
High Contrast, Nondescript, and color-blind players lose nothing.

## Typography

Three families, strict roles:

- **Work Sans** (`--font-headline`) - all chrome: buttons, tabs, rows, inputs,
  panel and card headings. The default `body` font.
- **Source Serif 4** (`--font-body`) - sustained prose only (handouts, Pages,
  notes), via `.editorial-body`. Measure capped ~46-75ch. Never set controls,
  tabs, table cells, or dense labels in the serif.
- **Bodoni Moda** (`--font-display`) - display only: rare marquee titles on
  welcome / empty surfaces.

The uppercase tracked eyebrow (`.eyebrow`) is an editorial device for
welcome / empty / onboarding surfaces only. Not for routine app chrome.

## Surfaces and elevation

This section describes Classic, and dialogs in both looks. Flat by default. A docked surface (one that does not float above the app plane)
gets a **0.5px hairline border** and a tonal surface step, not a shadow.
`box-shadow` is reserved for genuinely floating layers: modals, dropdowns,
drawers, toasts (see the `floating-control` / `drawer-*` / `elev-*` shadow
recipes in `design.json`). Corners stay at the 2-3px radius tokens.

## The Table look

Code: `src/ui/table/`, loaded only under Table. Every selector starts with
`[data-shell="table"]`, because the stylesheets stay in the page after a switch
back to Classic.

### Color

`table-tokens.css` is the only Table stylesheet that names a hex color;
`tableMaterials.test.js` checks this. It redefines the surface, ink, border and
status tokens on `:root`, so shared components and dialogs match without changes.

- Both times of day are white paper with dark ink. **Evening** (Dark theme) is
  the same paper with the light turned down: `#bfc1bf`, `#b5b7b5`, `#aaadab`.
  **Day** (Light theme): `#f3f4f3`, `#e9ebea`, `#dcdfde`. The automatic theme
  follows the system.
- The background is one dark wood texture under a wash (`--table-wash`), shown
  large so that it stays quieter than the map.
- Paper is neutral white. No cream, gold or leather, and no glow.
- Player fog is one solid dark gray (`--color-map-fog`). It must stay opaque,
  because it hides what is under it.
- Marks painted on the map have their own palette on `#map-canvas`.
- Every ink and surface pair meets WCAG AA (`tableContrast.test.js`). Put text on
  an object, never directly on the wood.

### Materials

`materials.css` holds wood, paper (`.table-paper`) and black plastic
(`.table-plastic`, which swaps the palette for everything on it). The shape of
one object is in the file of that object.

| Part | Object |
|---|---|
| Story and journal | Wire-bound ruled notebook |
| Sheet | Printed form with a black line around it |
| Cards | Ruled index cards |
| Dice | Faceted dice in a plastic tray with a blue mat |
| Map tools, phone bar | Black plastic |
| Turn order | Folded name cards |
| GM screen | Folded board with three sheets clipped to it |
| Room notice | Yellow sticky note |

Story text sits on the ruled lines: names and text take whole 28px lines. Do not
turn an object that holds controls or numbers, because turned text looks ragged.

### Objects

An object stays only if it shows a state, can be handled, and confirms what
happened.

| Object | State | Handling | Confirmation |
|---|---|---|---|
| End turn button | Who has the turn | Press to end the turn | The button names the next person |
| Dots | Action, bonus action, reaction, or points | Press, or play a card | Empty ring |
| Cards | Ready or sunk | Press; a sunk card takes a second press | The card sinks, the story records it |
| Sheet | Hit points or stress, conditions | Press the number or box | The boxes fill |
| Dice | Who threw (color), result | Press Roll | The dice stay on their faces |
| GM screen | Private or shown | Drag past it, or press Show | The story says what the GM shows |

Map tools are one list of plain line icons. Draw is a toggle that opens the
drawing tools below it. Every drag also has a button for keyboard and touch.

A control that is rarely needed waits in a menu: the guide and the people in the
room are in the campaign menu, and the dice tray names who sees a roll only when
that is not everyone.

### Elevation and shape

An object lies on the table with a small shadow (`--table-lie`). A raised card,
the notebook and the card with the turn have a larger one (`--table-lift`). A
sunk card is darker. A 2px ring inside the card marks the turn card and the card
that asks for a second press. Dots and avatars are round. Light comes from the
top left.

### Type

The same three families and roles. Work Sans sets controls, cards and numbers.
Source Serif 4 sets handouts, notes and other text to read.

### Layout

- **1100px and up:** tools and turn cards on the left, map in the middle,
  notebook on the right, your seat along the front edge.
- **769 to 1099px:** the same, with the front edge lowered at first. Lower works
  at every width while a map is down.
- **768px and under:** one pane at a time: Table, Book, and Sheet (players) or
  Screen (GM).
- **No map down:** the open book takes the middle and the tool rail is absent.

### Motion

Dice tumble for 0.5s and cards rise or sink in 0.25s. Both stop under reduced
motion, and the state stays readable from position, color and text.

## Motion and accessibility

- WCAG 2.1 AA across all four themes and both looks.
- `prefers-reduced-motion: reduce` neutralizes all animation/transition; the
  override sits at the top of `styles.css` and must not be overridden.
- Keep the **2px focus ring at 2px offset** on every interactive element
  (`outline: 2px solid var(--color-focus); outline-offset: 2px`).
- Every interactive surface is keyboard-reachable: real `<button>`, or
  `role="button"` + `tabindex="0"` + an Enter/Space handler. A clickable card
  that isn't keyboard-operable is a bug.

## Component recipes

Shared building blocks (reuse before inventing):

- **Buttons:** `.dbt` base + `.dbt--sm` / `.dbt--compact` / `.dbt--active` /
  `.dbt--danger`, `.btn-primary` for the single primary action.
- **Chip:** pill filter, ≥28px tall, transparent until hover/active.
- **Modal:** `src/ui/Modal.jsx` (overlay, focus trap, scroll lock, Esc,
  dirty-guard); mount imperatively via `src/ui/modal-host.js`.
- **Empty state:** `src/ui/EmptyState.jsx` + `.empty-state`.
- **Card:** clickable-card scaffold - `role="button"`, `tabindex="0"`,
  Enter/Space opens preview, click bails on `closest('button')`, a `__header`
  flex row, and an action row whose buttons `stopPropagation`. Selected state
  uses the accent trio above.
- **Tab toolbar:** `.tab-toolbar` header (title + actions), add and
  "from-SRD" actions in the toolbar, not scattered per surface.
- **Entity browser:** master/detail search + result list (search input, a
  `role="listbox"` of `role="option"` rows on a 0.5px-bordered container with
  hairline row dividers, detail pane with gated write actions).

## The rules (do / don't)

Do: ration the accent to live/selected/focused/primary; in Classic, separate
docked surfaces with the hairline and tonal steps, not shadow; in Table, add an
object only when it passes the three checks; set prose in Source Serif 4 and
everything else in Work Sans; pair every status color with an icon or label; keep
the 2px focus ring; reach for `--space-*` / `--border-radius-*` / `--z-*` tokens.

Don't: rebuild a wall-of-panels HUD (use mode-gated progressive disclosure);
drift into SaaS dashboard tropes (gradient hero metrics, identical icon-card
grids); add fantasy decoration (scrolls, filigree, Ren-fair fonts) to either
look, or Table's materials to Classic; use cream paper, gold or leather;
collapse into a chat clone; use a colored border-stripe >1px as an accent;
use gradient text, glassmorphism, or a second accent; put the eyebrow on routine
chrome; shadow a docked (non-floating) surface in Classic; hardcode a hex or
literal color name where a token exists; name a game system in `src/ui/table/`.
