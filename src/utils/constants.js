/**
 * MatrixVTT Global Constants
 */

// Replaced at build time by Vite/Vitest `define`. Falls back to 'dev'
// when bundling is bypassed (e.g. a raw Node import).
export const BUILD_VERSION =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';

export const STORAGE_KEYS = Object.freeze({
  DEBUG: 'vtt:debug',
  THEME: 'vtt-theme',
  ANNOUNCEMENTS: 'mvtt_announcements',
  RETRY_QUEUE: 'vtt:retry-queue',
  INITIATIVE_MODE_OVERRIDE: 'vtt:initiative-mode-override',
  AUTH_SESSION: 'vtt-auth-session',
  RECENT_SESSIONS: 'vtt-recent-sessions',
  ACCESSIBILITY: 'vtt:accessibility',
  // User-scoped: 'auto' | 'on' | 'off'.
  TOOLBAR_LABELS: 'vtt:toolbar-labels',
  // Base key; `${TOOL_HINT_SEEN}:${hint}` is then user-scoped.
  TOOL_HINT_SEEN: 'vtt:tool-hint-seen',
  COMBAT_AUTOMATION: 'vtt:combat-automation',
  // Base key for "who can read this room" being acknowledged. Per-room:
  // `${READABLE_NOTICE_SEEN}:${roomId}`, then user-scoped.
  READABLE_NOTICE_SEEN: 'vtt:readable-notice-seen',
  // Ids of the handouts for one player that this user has opened.
  // Per-room: `${LETTERS_OPENED}:${roomId}`, then user-scoped.
  LETTERS_OPENED: 'vtt:letters-opened',
  // When the last read recap was written. Per-room and user-scoped too.
  RECAP_SEEN: 'vtt:recap-seen',
  ACTIVE_ROOM: 'vtt:active-room',
  PENDING_INVITE: 'vtt:pending-invite',
  // The join request a player waits on. The record names its user.
  KNOCKED_ROOM: 'vtt:knocked-room',
  // Active UI mode (combat | narrative). Base key; per-room
  // storage builds `${UI_MODE}:${roomId}` and then user-scopes via
  // readUserScoped, so final key is `vtt:ui-mode:${roomId}::${userId}`.
  UI_MODE: 'vtt:ui-mode',
  // Cards kept in the hand. `${HAND}:${characterId}`, then user-scoped.
  HAND: 'vtt:hand',
  // Cached room id of the user's personal library, user-scoped via
  // readUserScoped so it survives a different account logging in.
  LIBRARY_ROOM: 'vtt:library-room',
  // Turn notification preferences (desktop popup, chime). Personal and
  // user-scoped: two accounts on one browser must not inherit each
  // other's interruptions.
  TURN_NOTIFY: 'vtt:turn-notify',
  // Which left-index sections the reader left open. A viewing
  // preference, so user-scoped and deliberately not per room.
  LEFT_INDEX_SECTIONS: 'vtt:left-index-sections',
  // Saved dice formulas. Personal, device-local, user-scoped.
  DICE_MACROS: 'vtt:dice-macros',
  ROLL_VISIBILITY: 'vtt:roll-visibility',
  // Per-user chrome layout preference (text | icon). User-scoped via
  // readUserScoped; a personal viewing choice, never synced to the room.
  LAYOUT_MODE: 'vtt:layout-mode',
  // Set once the reader answered the "take a tour?" offer. User-scoped.
  TOUR_SEEN: 'vtt:tour-seen',
  // Unsent Yjs updates awaiting retry; room-scoped as `${key}:${roomId}`.
  YJS_PENDING: 'vtt:yjs-pending'
});

// Canonical UI mode names. The shell reads `tablePhaseSignal` and sets
// `data-ui-mode="<value>"` on the .shell root; CSS selectors keyed off
// that attribute drive per-mode layout, widths, and visibility.
// What a chat-log entry records. Filters and the system-row icon key on it.
export const LOG_KINDS = Object.freeze({
  CHAT: 'chat',
  DICE: 'dice',
  COMBAT: 'combat',
  MAP: 'map',
  SCENE: 'scene',
  NOTE: 'note',
});

export const UI_MODES = Object.freeze({
  COMBAT: 'combat',
  NARRATIVE: 'narrative',
});


// Chrome layout modes. `App` stamps `data-layout="<value>"` on the .shell
// root; CSS keyed off it flips the text index/tabs to the icon-only rail
// and icon tabs. `text` is the default so existing users are unaffected.
export const LAYOUT_MODES = Object.freeze({
  TEXT: 'text',
  ICON: 'icon',
});

const LAYOUT_MODE_VALUES = /** @type {readonly string[]} */ (
  Object.freeze(Object.values(LAYOUT_MODES))
);

/**
 * @param {unknown} v
 * @returns {v is 'text' | 'icon'}
 */
export function isLayoutMode(v) {
  return typeof v === 'string' && LAYOUT_MODE_VALUES.includes(v);
}

// Per-(user, room) localStorage namespaces - keys are built as
// `${prefix}${userId}:${roomId}`. Centralized so cleanup (e.g.
// logout sweeps) can iterate without hardcoding the prefix strings.
export const STORAGE_KEY_PREFIXES = Object.freeze({
  MAP_STRIP: 'vtt-map-strip:',
  SHEET_PANEL: 'vtt-sheet-panel:',
  ICON_RAIL_DRAWER: 'vtt-icon-rail-drawer:',
  TOOL_GROUP: 'vtt-tool-group:',
  FOCUS_MODE: 'vtt-focus-mode:',
  // Unsent chat text, in sessionStorage, keyed by room id only.
  CHAT_DRAFT: 'vtt:chat-draft:',
});

// IconRail drawer identifiers - values written to per-(user, room)
// sessionStorage and read by IconRail to restore which drawer was
// open on the last visit. `null` is "drawer closed".
export const ICON_RAIL_DRAWERS = Object.freeze({
  SCENES:  'scenes',
  JOURNAL: 'journal',
  MENU:    'menu',
});

// MapStrip toolbar groups. The active group filters which tools are
// visible; persisted per-(user, room). Measure is a Navigation tool -
// reading the map is not a mode of its own.
export const TOOL_GROUPS = Object.freeze({
  NAVIGATION:  'navigation',
  DRAWING:     'drawing',
  GM:          'gm',
});

// Channels rail / centre-column routing. Values are the strings
// written to localStorage and read by LogContainer / ChannelsRail.
export const CHANNEL_KEYS = Object.freeze({
  LIVE: 'live',
  SCENE_PREFIX: 'scene:',
  NOTES_HANDOUTS: 'notes:handouts',
  NOTES_PAGES: 'notes:pages',
});

// Plain-text msgtype on m.room.message events. The event type itself
// is already `EVENT_TYPES.ROOM_MESSAGE`.
export const ROOM_MESSAGE_MSGTYPE_TEXT = 'm.text';

export const ENTITY_TYPES = Object.freeze({
  PC: 'pc',
  NPC: 'npc'
});

/**
 * Canonical toast levels.
 *
 * @typedef {'info' | 'success' | 'warn' | 'warning' | 'error'} ToastLevel
 */
export const TOAST_LEVEL = Object.freeze({
  INFO: 'info',
  SUCCESS: 'success',
  WARN: 'warn',
  ERROR: 'error',
});


// Initiative resolution modes configurable per ruleset / per session.
export const INITIATIVE_MODES = Object.freeze({
  INDIVIDUAL: 'individual', // each combatant rolls (classic d20)
  SIDE:       'side',       // one roll per side; tokens on same side share init
  STATIC:     'static'      // sort by tie_break_stat, no roll
});

export const DEFAULT_ACTION_ECONOMY = Object.freeze([
  { key: 'action_used', label: 'A', title: 'Action' },
  { key: 'bonus_action_used', label: 'B', title: 'Bonus Action' },
  { key: 'reaction_used', label: 'R', title: 'Reaction', off_turn: true },
]);

// Token side for side-based initiative and visual tagging.
export const DISPOSITIONS = Object.freeze({
  FRIENDLY: 'friendly',
  HOSTILE:  'hostile',
  NEUTRAL:  'neutral'
});

// Parts of the app a guide can hide until a beat unlocks them.
export const GUIDE_AREAS = Object.freeze(['dice', 'sheet', 'combat', 'maps', 'handouts', 'chat']);

// Who moves a guide on: the GM for everyone, or each user alone.
export const GUIDE_PACE = Object.freeze({ GM: 'gm', SELF: 'self' });

export const EVENT_TYPES = Object.freeze({
  SETTINGS: 'com.vtt.settings',
  MAP: 'com.vtt.map',
  FOG: 'com.vtt.fog',
  INITIATIVE: 'com.vtt.initiative',
  TOKEN: 'com.vtt.token',
  CHARACTER: 'com.vtt.character',
  NPC: 'com.vtt.npc',
  ITEM: 'com.vtt.item',
  SPELL: 'com.vtt.spell',
  DRAWING: 'com.vtt.drawing',
  HANDOUT: 'com.vtt.handout',
  PAGE: 'com.vtt.page',
  TABLE: 'com.vtt.table',
  PIN: 'com.vtt.pin',
  CLOCK: 'com.vtt.clock',
  PATH: 'com.vtt.path',
  GUIDE: 'com.vtt.guide',
  GUIDE_PROGRESS: 'com.vtt.guide_progress',
  PING: 'com.vtt.ping',
  MEASURE: 'com.vtt.measure',
  ASK: 'com.vtt.ask',
  TEMPLATE: 'com.vtt.template',
  WALL: 'com.vtt.wall',
  LIGHT: 'com.vtt.light',
  ROOM_NAME: 'm.room.name',
  ROOM_MEMBER: 'm.room.member',
  ROOM_MESSAGE: 'm.room.message',
  POWER_LEVELS: 'm.room.power_levels',
  JOIN_RULES: 'm.room.join_rules',
  GUEST_ACCESS: 'm.room.guest_access',
  ROOM_ENCRYPTION: 'm.room.encryption',
  ROOM_CREATE: 'm.room.create',
  ROOM_TOPIC: 'm.room.topic',
  REDACTION: 'm.room.redaction',
  REACTION: 'm.reaction',
  CANONICAL_ALIAS: 'm.room.canonical_alias',
  TOMBSTONE: 'm.room.tombstone',
  SPEAK_AS_TOKEN: 'com.vtt.speak_as_token',
  // Custom message-content field carrying the chosen tone for Say-mode
  // chat. Value shape: { name: string, color?: string }. The bracket
  // prefix in `body` is the authoritative render; this field is metadata
  // so clients can colour-tint the entry.
  TONE: 'com.vtt.tone',
  DAMAGE_EVENT: 'com.vtt.damage_event',
  // A combat action sent with chat announcements off. Content: { body, vtt_action }.
  // Foreign clients ignore the type, so no chat line shows there.
  ACTION_EVENT: 'com.vtt.action',
  // Personal content library. LIBRARY_MARKER (empty state_key) tags a room
  // as a user's library; LIBRARY_ENTRY holds one reusable entry per
  // state_key. Both live in a dedicated library room, never a campaign room.
  LIBRARY_MARKER: 'com.vtt.library',
  LIBRARY_ENTRY: 'com.vtt.library_entry',
});

// Structured payload that rides on game announcements next to the text
// body. The log reads it to build turn blocks and result cards.
export const VTT_ACTION_FIELD = 'vtt_action';
export const VTT_ACTION_VERSION = 1;
// A live action the server created longer ago than this (its `unsigned.age`)
// arrived late (reconnect, sync gap), so it logs without a float or spotlight.
export const STALE_ACTION_MS = 5000;

// Pause after a 429 that names no retry_after_ms.
export const RATE_LIMIT_DEFAULT_WAIT_MS = 5000;

export const ACTION_TYPES = Object.freeze({
  ROLL:         'roll',
  ATTACK:       'attack',
  DAMAGE:       'damage',
  HEAL:         'heal',
  TURN:         'turn',
  ROUND:        'round',
  COMBAT_START: 'combat_start',
  COMBAT_END:   'combat_end',
  PAUSE:        'pause',
  RESUME:       'resume',
  REQUEST:      'request',
});

export const ATTACK_OUTCOMES = Object.freeze({
  HIT:    'hit',
  MISS:   'miss',
  CRIT:   'crit',
  FUMBLE: 'fumble',
});

// Content kinds a library entry can hold. Values match the entity noun used
// by the insert/save flows; do not reuse EVENT_TYPES strings here.
export const LIBRARY_KIND = Object.freeze({
  CHARACTER: 'character',
  NPC:       'npc',
  ITEM:      'item',
  SPELL:     'spell',
  MAP:       'map',
  RULESET:   'ruleset',
  GUIDE:     'guide',
  CLOCK:     'clock',
});

// Matrix caps a state event near 64KB; stay clear so headers/signatures fit.
export const LIBRARY_ENTRY_MAX_BYTES = 60000;

// What an uploaded asset is for. Deliberately not LIBRARY_KIND: that is
// the cross-room content library's vocabulary for entity content, and
// this is a per-room list of media references.
export const ASSET_KINDS = Object.freeze({
  MAP:      'map',
  PORTRAIT: 'portrait',
  HANDOUT:  'handout',
  OTHER:    'other',
});

// Yjs history is append-only, so the room's asset list has to be bounded
// or it grows the document for the life of the campaign. At ~160 bytes a
// record this caps the collection near 32KB.
export const ASSET_LIBRARY_MAX_ENTRIES = 200;

// Yjs CRDT transport: UPDATE and SYNC_VECTOR are timeline events,
// SNAPSHOT is a chunked state event (GM-only, PL 50).
export const YJS_EVENT_TYPES = Object.freeze({
  UPDATE: 'com.matrixvtt.yjs.update',
  SNAPSHOT: 'com.matrixvtt.yjs.snapshot',
  SYNC_VECTOR: 'com.matrixvtt.yjs.sync_vector',
});

export const PAGE_KINDS = Object.freeze({
  JOURNAL: 'journal',
  LORE:    'lore',
  FICTION: 'fiction',
  PREP:    'prep',
});

export const PAGE_VISIBILITY = Object.freeze({
  PRIVATE: 'private',
  GM:      'gm',
  PLAYERS: 'players',
});

export const VTT_EVENTS = Object.freeze({
  DICE_ROLL_RESULT: 'vtt:dice-roll-result',
  DAMAGE: 'vtt:damage',
  HEAL: 'vtt:heal',
  VIEW_SHEET: 'vtt:view-sheet',
  ERROR: 'vtt:error',
  CHAT_MESSAGE: 'vtt:chat-message',
  RATE_LIMITED: 'vtt:rate-limited',
  QUEUE_PENDING: 'vtt:queue-pending',
  QUEUE_EMPTY: 'vtt:queue-empty',
  SYNC_ERROR: 'vtt:sync-error',
  SYNC_RECOVERED: 'vtt:sync-recovered',
  SYNC_DEAD: 'vtt:sync-dead',
  LEAVE_ROOM: 'vtt:leave-room',
  RETURN_TO_ROOMS: 'vtt:return-to-rooms',
  DELETE_SESSION: 'vtt:delete-session',
  CAPABILITIES_DENIED: 'vtt:capabilities-denied',
  ROOM_UPGRADED: 'vtt:room-upgraded',
  ANNOUNCE: 'vtt:announce',
  THEME_CHANGE: 'vtt:theme-change',
  TIMELINE_EVENT: 'matrix:timeline-event',
});

export const TABS = Object.freeze({
  NPC: 'npc',
  SHEET: 'sheet',
  ITEMS: 'items',
  SPELLS: 'spells',
  SKILLS: 'skills',
  COMBAT: 'combat',
  PARTY: 'party',
  GM: 'gm'
});

// The widget API's stand-in when the host never reports who the user is.
export const UNRESOLVED_USER_ID = '@unknown:server';

export const DEFAULTS = Object.freeze({
  GRID_PX: 40,
  MAP_TILE: 'stone-floor',
  SYSTEM: 'generic',
  DEBOUNCE_DELAY: 400,
  // Becomes the Matrix room's display name when the GM leaves the
  // field blank, so it keeps the product prefix to stay findable in
  // Element's room list.
  CAMPAIGN_NAME: 'MatrixVTT Campaign',
  HP_ZONES: Object.freeze({ HEALTHY: 0.5, WOUNDED: 0.25 }),
});
