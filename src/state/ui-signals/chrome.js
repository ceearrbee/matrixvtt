/**
 * Shell chrome signals: sheet tab and selection, rails, panels, mobile
 * pane, theme and floating docs.
 * Local to this client; none of it round-trips through Matrix.
 */

import { signal, computed } from '@preact/signals';
import { TABS, LAYOUT_MODES } from '../../utils/constants.js';
import { LOOKS } from '../../utils/ui-constants.js';

/**
 * Currently-visible tab in the sheet panel. `tab-navigation.switchTab`
 * writes, `SheetPanel.jsx` reads.
 */
export const activeTabSignal = signal(/** @type {string} */ (TABS.SHEET));

/**
 * Per-user chrome layout preference (text | icon). `App` reads it to stamp
 * `data-layout` on the shell; `ui-mode.hydrateLayoutMode` / `setLayoutMode`
 * write it. Defaults to text so nothing changes until the user opts in.
 */
export const layoutModeSignal = /** @type {import('@preact/signals').Signal<'text' | 'icon'>} */ (
  signal(LAYOUT_MODES.TEXT)
);

/**
 * Selection state for the character and NPC sheets - not synced to
 * Matrix, but needs signal-driven rerendering so `NPCSheet.jsx` and
 * `CharacterSheet.jsx` refresh when the selection is cleared or
 * switched without a full-panel rerender.
 */
export const selectedCharacterIdSignal = signal(null);
export const selectedNPCIdSignal = signal(null);

/**
 * Currently inspected entity id (character or NPC) across the sheet/companion panels.
 */
export const selectedEntitySignal = computed(() => {
  if (activeTabSignal.value === TABS.SHEET) {
    return selectedCharacterIdSignal.value;
  }
  return selectedNPCIdSignal.value || selectedCharacterIdSignal.value || null;
});

/**
 * Active theme name: 'auto' | 'light' | 'dark' | 'high-contrast'.
 * Mirrors `document.documentElement[data-theme]` (default 'auto' when
 * the attribute is absent). `restoreTheme` / `toggleTheme` in
 * `src/ui/theme.js` write through to this signal so the Header's
 * tooltip + icon refresh reactively when the theme changes.
 */
export const themeSignal = signal('auto');

/**
 * The stored Look setting (LOOKS). `activeLook` in ui/look.js decides
 * whether the theme lets it apply.
 */
export const lookSignal = signal(/** @type {string} */ (LOOKS.TABLE));

/** Where the user put the notebook of the Table look: 'side', 'bottom', or null to go by the width. */
export const storyPositionSignal = signal(/** @type {'side' | 'bottom' | null} */ (null));

/**
 * Open floating doc panels (handouts + pages). Each entry:
 *   { key: '<kind>:<id>', kind: 'handout' | 'page', id }
 * Multiple may be open at once. Array order is stacking order - the
 * last entry is the front panel, and clicking one moves it to the end.
 *
 * `ui.openDoc(kind, id)` / `ui.closeDoc(key)` / `ui.bringDocToFront(key)`
 * write; `App.jsx` reads to render the FloatingDocs host.
 */
export const openDocsSignal = signal(/** @type {Array<{key: string, kind: 'handout'|'page', id: string, seq?: number}>} */ ([]));

/**
 * Active mobile pane (≤768px only). Drives the bottom tab bar: exactly one
 * shell surface fills the main area at a time. Mirrored to
 * `data-mobile-pane` on `.shell` by App.jsx; the matching CSS lives in the
 * mobile @media block, so this signal is inert on desktop.
 *   - 'chat'    - the conversation log (default)
 *   - 'map'     - the Konva map, full pane
 *   - 'panel'   - the right rail (Sheet / Combat sidebar / Party, by mode)
 *   - 'journal' - the left IconRail (channels / scenes / journal / GM)
 * Session-only (not persisted) - a fresh load starts on Chat. A player with a
 * map on a phone is shown Map instead until a tab is tapped (ui/phone-layout.js).
 */
export const mobilePaneSignal = signal(
  /** @type {'chat' | 'map' | 'panel' | 'journal'} */ ('chat'),
);

/**
 * True once the user has tapped a tab in the phone tab bar. Until then a
 * player's pane follows the dock default (the map, once there is one).
 */
export const mobilePaneChosenSignal = signal(false);

/** The page of the Table notebook that is up where it shows one page at a time. */
export const notebookPageSignal = signal(/** @type {'story' | 'journal'} */ ('story'));

/** The player's phone chat dock: open to the full log, or the short strip. */
export const phoneDockExpandedSignal = signal(false);

/**
 * Session-only flag: has the user manually picked a sheet tab this
 * session? When false, switching UI mode retargets `activeTabSignal`
 * to the mode's default (narrative → Sheet, combat → Combat). The first
 * `switchTab` call flips this true so the mode effect stops overriding
 * the user's pick. Intentionally not persisted - a fresh page load
 * re-opens the door to mode-driven defaults.
 */
export const tabManuallyChosenSignal = signal(false);

/**
 * Currently-open IconRail drawer, or null when the rail is collapsed
 * to icons-only. Values come from `ICON_RAIL_DRAWERS`:
 *   'scenes' | 'journal' | 'npcs' | 'items' | 'maps' | 'menu' | null
 *
 * Persisted per-(user, room) via sessionStorage with prefix
 * `STORAGE_KEY_PREFIXES.ICON_RAIL_DRAWER`. Hydration on user/room-known
 * boot from `src/ui/ui-mode.js`'s lifecycle wiring; modes also set a
 * default-open drawer (Narrative → journal) via the
 * `defaultDrawerFor` helper unless the user has manually picked.
 */
export const openIconRailDrawerSignal = signal(/** @type {string | null} */ (null));

/**
 * Width of the right companion, in pixels. Lives here rather than in
 * the companion because the grid track that uses it is declared on
 * `.shell`, and a custom property set on a child cannot reach its
 * parent's `grid-template-columns`.
 */
export const sheetPanelWidthSignal = signal(/** @type {number | null} */ (null));

/**
 * Focus mode: both rails collapse, leaving the header, the map, the
 * conversation and the composer. Mirrored to `data-focus` on the shell
 * by App.jsx; per (user, room) like the phase it sits beside.
 */
export const focusModeSignal = signal(false);

/**
 * Session-only flag mirroring `tabManuallyChosenSignal` for the rail:
 * once the user manually toggles a drawer, mode changes stop opening a
 * default drawer over their pick.
 */
export const drawerManuallyChosenSignal = signal(false);

/**
 * Desktop right companion panel collapse state.
 */
export const companionCollapsedSignal = signal(false);

/**
 * Table look FullSheet overlay open state.
 */
export const fullSheetOpenSignal = signal(false);

/**
 * Desktop left navigation rail collapse state.
 */
export const leftRailCollapsedSignal = signal(false);
