/**
 * Connection, media and sync-health signals: the live session's server
 * address, token and media fetching, plus the pills the header reads.
 * Local to this client; none of it round-trips through Matrix.
 */

import { signal } from '@preact/signals';
import { STORAGE_KEYS } from '../../utils/constants.js';

/**
 * Debug-bar visibility. Backed by a signal (not just the localStorage
 * getter) so toggling re-renders the App reactively; a plain getter
 * read does not, because re-invoking the root render is a no-op when
 * no subscribed signal changed. Seeded from localStorage / ?debug=1.
 */
function _readDebugFlag() {
  try {
    return localStorage.getItem(STORAGE_KEYS.DEBUG) === '1'
      || new URLSearchParams(location.search).get('debug') === '1';
  } catch { return false; }
}
export const debugModeSignal = signal(_readDebugFlag());

/**
 * Homeserver base URL for the live session, set once at bootstrap.
 *
 * Lives here rather than being threaded through props because every
 * `<img>` that shows an `mxc://` portrait needs it, and those are
 * scattered across the sheet, the roster, the log and the pickers.
 * Read through `src/utils/media-src.js`, never directly.
 */
export const homeserverSignal = signal(null);

/**
 * Client access token for the live session, set alongside the
 * homeserver. Needed because authenticated media (Matrix 1.11, enforced
 * by Synapse 1.146) has to be fetched with an Authorization header
 * rather than linked to directly. Widget mode never obtains one.
 */
export const accessTokenSignal = signal(null);

/**
 * Bumped whenever a piece of `mxc://` media finishes resolving.
 * `mediaSrc` reads it, so any component rendering a portrait subscribes
 * to it for free and repaints when the blob lands.
 */
export const mediaVersionSignal = signal(0);

/**
 * How to fetch `mxc://` media when this session has no access token of
 * its own. Widget mode sets it to the host client's downloader; the
 * standalone app leaves it null and uses its own token.
 *
 * @type {import('@preact/signals').Signal<((mxc: string, size?: any) => Promise<Blob|null>)|null>}
 */
export const mediaDownloaderSignal = signal(null);

/**
 * Sync health for the header pill. True = "Live"; false = "Reconnecting".
 * Written by the Matrix sync lifecycle handlers in `lifecycle-init.js`;
 * read by `Header.jsx` and `sync/sync-banner.js`. Was a plain `ui._syncOk`
 * property - Header never re-rendered on flip; the imperative
 * updateSyncBadge() DOM-patched the button instead.
 */
export const syncOkSignal = signal(false);

/**
 * Pending Matrix write queue depth. Bumped by `vtt:queue-pending` /
 * `vtt:queue-empty` events. Read by `sync/ApiStatus.jsx` and
 * `sync/sync-banner.js`. Was a plain `ui._queueCount` property - ApiStatus
 * relied on a 1Hz tick to repaint stale values.
 */
export const queueCountSignal = signal(0);

/**
 * Unified sync-progress surface. One bar reflects whichever sync phase is
 * active - connecting/reconnecting, loading history, draining queued writes,
 * or saving live state. `total: 0` means indeterminate (animated bar, no %).
 * Aggregated by `ui/sync/sync-progress.js`; read by `ui/sync/SyncProgress.jsx`.
 * @type {import('@preact/signals').Signal<{active: boolean, label: string, done: number, total: number}>}
 */
export const syncProgressSignal = signal({ active: false, label: '', done: 0, total: 0 });

// GM/player power-level split failed during setup. Holds the intended
// gm id list so the GM panel can retry; null = healthy.
export const plSplitFailedSignal = signal(/** @type {string[] | null} */ (null));

/**
 * Whether the game is paused, by the latest pause or resume in the room. `at`
 * is its server time, or Infinity once a live one came in: history loaded later is older.
 */
const RUNNING = { paused: false, at: -Infinity };
export const pauseSignal = signal(RUNNING);

/** A pause must not follow a user into another room. */
export function resetPauseSignal() {
  pauseSignal.value = RUNNING;
}
