# MatrixVTT Product Context

Strategic design context for UI work. The visual system lives in DESIGN.md;
this file covers who the product serves and how it should feel.

## Register

Product. Design serves the task of running a live tabletop game; it never
performs at the expense of play. Clarity during a session beats spectacle.

## Users

- **Game masters** prepping and running live sessions in the browser: loading
  maps, placing tokens, revealing fog, tracking initiative, sharing handouts.
- **Players** joining by invite: chat, dice, their character sheet, and the map.
- Neither group is assumed to know Matrix. Both may play from a tablet or phone.

## North star

**"The Player's Almanac."** Editorial restraint, not fantasy costume. The
interface reads like a well-set reference book a table keeps open during play:
quiet chrome, typographic hierarchy, content first.

## Two looks

Both looks use the same room, rules, map, dice and dialogs. People in different
looks play the same game together. Look is a personal setting, stored per
browser in Settings.

- **Table** is the default. The book lies open on a wooden table: the map on
  top, your sheet, dice and cards along the front edge, and a standing screen
  for the GM. Without a map, the open book takes the middle, so a game can run
  entirely from it.
- **Classic** is the earlier interface, kept whole and chosen in Settings. High
  Contrast and Nondescript always open Classic, because Table has no version of
  them yet.

Table draws an object only if it passes three checks: it shows a state, it can
be handled, and it confirms what happened. The End turn button shows who has the
turn, ends the turn when pressed, then names the next person. Anything that
fails a check is a plain control or is left out. Map tools are plain line icons.

## Brand personality

- Calm and confident during a live game; the UI never competes with the table.
- Bookish rather than dashboard-like; prose is set in serif, controls are not.
- Honest about state: live, syncing, and error states are always visible and
  never conveyed by color alone.

## Anti-references

- Fantasy-costume UI: scrolls and torn parchment, dragon kitsch, medieval
  fonts. Table has the things people really put on a table, and none of them is
  there as ornament.
- Antique materials: cream paper, gold, leather, glows. Table's paper is white, its
  trays are black plastic, and its wood is dark and quiet.
- Dense MMO-style HUDs where every feature has a permanent button.
- Generic SaaS dashboard chrome (metric cards, gradient accents).

## Design principles

1. **Type:** Work Sans for chrome and headlines, Source Serif 4 for prose,
   Bodoni Moda for display only. Serif is prose-only; controls are always
   Work Sans.
2. **Color:** dark-default, four-theme token system (Dark / Light / High
   Contrast / Nondescript) from one `--color-*` contract. One rationed accent
   for live/selected/focused/primary only: Table Blue, in both looks.
   Green/amber/red for status, never by color alone.
3. **Surfaces:** both looks are flat, with hairline borders (0.5px in Classic,
   1px in Table) and sharp 2-3px radii. `box-shadow` is only for floating layers
   and, in Table, for raised cards.
4. **Accessibility:** WCAG 2.1 AA across all four themes; honor
   `prefers-reduced-motion`; keep the 2px focus ring.
5. **Density is mode-gated:** show what the current role and moment need;
   GM power tools are disclosed on intent, not fanned out permanently.
6. **The rules advise, people decide:** a card that cannot be played now sinks
   and gives its reason. A second press plays it, and everyone reads "played
   anyway".
7. **No system is privileged:** piles, costs and reasons come from the active
   ruleset. Table code names no game system.
