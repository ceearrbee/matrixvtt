/**
 * Map tool and token selection signals.
 * Local to this client; none of it round-trips through Matrix.
 */

import { signal } from '@preact/signals';

/**
 * Currently-selected token id. Backs `StateManager.selectedToken` so
 * the Sheet / NPC panels re-render when the user clicks a different
 * token on the map (or via context menu, preview, drag, etc.).
 * Without this signal, plain-property writes never woke Preact
 * subscribers - the deferred half of the "View Full Sheet" bug.
 */
export const selectedTokenSignal = signal(null);

/**
 * Every token the next gesture acts on. `selectedTokenSignal` holds
 * this set's primary, so readers that only care about one token are
 * unaffected by a group selection. Operations live in
 * `src/map/token-selection.js`.
 */
export const selectedTokenIdsSignal = signal(new Set());

/**
 * Active toolbar tool group in MapStrip - one of TOOL_GROUPS values.
 * Defaults to navigation; persisted per-(user, room) via sessionStorage
 * with prefix `STORAGE_KEY_PREFIXES.TOOL_GROUP`.
 */
export const activeToolGroupSignal = signal('navigation');

/** Active map tool id (`pointer`, `pencil`, `measure`, `wall`, etc.). */
export const activeMapToolSignal = signal('pointer');

/**
 * Active one-shot map mode (ping, facing, or area selection).
 * Token and item placements use `pendingPlacementSignal` in `signals.js`.
 */
export const oneShotMapModeSignal = signal(null);

/**
 * Grid calibration in progress: null when idle, otherwise the map being
 * calibrated and the box the GM last dragged over one of its grid squares
 * (null until the first drag).
 * @type {import('@preact/signals').Signal<null | { mapId: string, box: null | { x1: number, y1: number, x2: number, y2: number } }>}
 */
export const gridCalibrationSignal = signal(null);

/** The wall tool draws doors. Off again once the tool is put away. */
export const drawsDoorsSignal = signal(false);

/**
 * What players ask this GM for, oldest first and one for each person: to
 * go through a pin or to open a door.
 * @type {import('@preact/signals').Signal<{ userId: string, kind: string, targetId: string }[]>}
 */
export const asksSignal = signal([]);

/** A measured line that taps drew still lies on the map. */
export const measuredSignal = signal(false);

/** Fog brush width in squares. */
export const fogBrushSizeSignal = signal(2);

/** Toolbar text labels: 'auto' | 'on' | 'off'. Hydrated per user. */
export const toolbarLabelsSignal = signal(/** @type {string} */ ('auto'));

/**
 * The GM is looking at the map the way a player does: fog at full
 * strength, GM-only layers hidden. Local to this client; nothing is
 * written to the room.
 */
export const viewAsPlayerSignal = signal(false);
