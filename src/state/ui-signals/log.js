/**
 * Game log and chat-composer signals: log versioning, the pinned result,
 * log collapse, reply and scene context, speaking mode and dice macros.
 * Local to this client; none of it round-trips through Matrix.
 */

import { signal } from '@preact/signals';

/**
 * Monotonically-increasing version token bumped whenever
 * `ui.activityLog` is appended or cleared. Components that render
 * the log (DiceBar, LogPanel) read `.value` in render and rerender
 * automatically on change.
 */
export const logVersionSignal = signal(0);

export function bumpLogVersion() {
  logVersionSignal.value = logVersionSignal.value + 1;
}

/**
 * The newest live combat result as a merged card (see `mergeActionCards`),
 * or null. Set by `log-spotlight.js` for live entries only, cleared at a turn
 * or combat boundary or when the GM dismisses it. Local to this client.
 * @type {import('@preact/signals').Signal<Record<string, any>|null>}
 */
export const latestActionSignal = signal(null);

export const speakAsSignal = signal('');

/** Who sees the next dice roll: 'public', 'hidden' (GM and roller) or 'self'. */
export const rollVisibilitySignal = signal('public');

/**
 * Reply-in-thread context for the chat input. When non-null the next
 * outgoing message will carry m.relates_to with rel_type='m.thread'.
 * Shape: { rootEventId: string, rootSender: string, rootPreview: string } | null
 */
export const replyContextSignal = signal(null);

/**
 * Active "scene" the chat input is currently posting into. While set,
 * every non-whisper send carries `m.relates_to: { rel_type: 'm.thread',
 * event_id: <eventId> }` so the post lands under the scene root in
 * foreign Matrix clients (Element / Element X / FluffyChat). Whispers
 * always escape the scene to preserve recipient-only delivery.
 *
 * Persisted to localStorage keyed by room id by `src/ui/scene-mode.js`
 * so a refresh keeps the user in-scene.
 *
 * Shape: { eventId: string, title: string } | null
 */
export const activeSceneSignal = signal(/** @type {{eventId: string, title: string} | null} */ (null));

/**
 * Chat speaking mode. Drives both the outgoing msgtype and the log/render
 * styling:
 *   - 'say'      → m.text (existing behaviour) - supports tone + persona
 *   - 'describe' → m.emote (third-person action) - supports persona
 *   - 'ooc'      → m.notice (out-of-character) - no persona, no tone
 *
 * Session-scoped; not persisted across reloads.
 */
export const chatModeSignal = signal('say');

/**
 * Selected tone for Say-mode messages. Shape: { name, color? } | null.
 * When set, outgoing bodies are prefixed `[Name] body` and the event
 * carries a `com.vtt.tone` field with the colour metadata. Hidden /
 * ignored in Describe and OOC modes.
 *
 * Session-scoped; stays sticky across sends until the user clears or
 * picks a different tone.
 */
export const chatToneSignal = signal(null);

/**
 * Active channel the conversation-first shell is currently focused on.
 * Written by `ChannelsRail.jsx` (the left rail in the new shell);
 * consumers (LogContainer, SheetPanel) read it to decide which surface
 * to render in the centre column.
 *
 * Values are flat strings so the rail can publish anything it wants
 * without consumers needing a tagged-union match:
 *   - 'live'             → live chronological chat
 *   - 'scene:<eventId>'  → a specific scene thread
 *   - 'notes:handouts'   → handouts list
 *   - 'notes:pages'      → pages list
 *
 * The signal itself is the in-memory mirror of the per-(user, room)
 * localStorage stamp `vtt-channels-rail:<userId>:<roomId>`; the rail
 * hydrates it on mount and writes through on change.
 */
export const activeChannelSignal = signal('live');

/**
 * True while the log is a strip because the GM has a scene-edit or fog
 * tool active. Written only by `syncLogCollapse` / `showLog` in
 * `src/ui/log-collapse.js`.
 */
export const logCollapsedSignal = signal(false);

/**
 * The tool on which the GM pressed "Show log", or null. The override
 * holds only while that tool stays active.
 */
export const logOverrideToolSignal = signal(/** @type {string | null} */ (null));

// Saved dice formulas for the logged-in user, mirrored from
// localStorage so the composer's macro list repaints when one is
// saved. See src/ui/dice-macros.js.
export const diceMacrosSignal = signal(/** @type {string[]} */ ([]));
