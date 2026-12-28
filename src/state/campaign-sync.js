/**
 * Bulk seed + transport for full-campaign
 * import/export.
 *
 * Lives in the state layer because both `importCampaign` (local-only
 * reset from a JSON blob) and `syncCampaignToMatrix` (bulk push to the
 * room) intentionally touch every collection; enforcing per-entity
 * facade calls for each one would hand-roll the same iteration the
 * StateManager already owns. Kept as plain functions operating on a
 * StateManager so tests can seed a minimal sm without a real client.
 */

import { FOG_MODES } from '../utils/ui-constants.js';
import { fogSignal } from './signals.js';
import { writeFog } from './fog-store.js';
import { applySettings } from './syncer-apply.js';
import { refreshListing } from './campaign-listing.js';
import { KEYED_COLLECTIONS } from './stateManager-yjs-bridges.js';
import { EVENT_TYPES } from '../utils/constants.js';
import { isValidEntry } from '../utils/schemas.js';

const CAMPAIGN_FORMAT_VERSION = 1;

// Entries of these collections are checked on the way in, so one bad entry cannot break the room.
const CHECKED_TYPES = {
  guides: EVENT_TYPES.GUIDE,
  clocks: EVENT_TYPES.CLOCK,
  paths: EVENT_TYPES.PATH,
  guideProgress: EVENT_TYPES.GUIDE_PROGRESS,
};

function checkedEntries(field, entries) {
  const type = CHECKED_TYPES[field];
  if (!type) return { kept: entries, skipped: 0 };
  const offered = Array.isArray(entries) ? entries : [];
  const kept = offered.filter((entry) => isValidEntry(type, entry));
  return { kept, skipped: offered.length - kept.length };
}

/**
 * Serialise all VTT state into a plain JSON-serialisable object.
 */
export function exportCampaign(state) {
  const mapOf = (m) => Array.from(m.entries()).map(([id, v]) => ({ id, ...v }));
  return {
    vtt_export_type: 'campaign',
    version: CAMPAIGN_FORMAT_VERSION,
    exported_at: Date.now(),
    settings: { ...state.settings },
    ...Object.fromEntries(KEYED_COLLECTIONS.map((field) => [field, mapOf(state[field] ?? new Map())])),
    fog: Object.fromEntries(
      Array.from(fogSignal.value.entries()).map(([id, f]) => [
        id,
        { ...f, revealed: [...(f?.revealed ?? [])] },
      ])
    ),
    initiative: { ...state.initiative, order: [...(state.initiative?.order ?? [])] },
    drawings: [...(state.drawings ?? [])],
    activeMapId: state.roomMapId ?? null,
  };
}

/**
 * Restore StateManager collections + singletons from an export blob.
 * Local-only - does not fire Matrix events. Used by dev reset and the
 * import-from-file flow, which calls `syncCampaignToMatrix` afterwards
 * to push to the room. An entry that fails its validator is left out.
 * @returns {{ skipped: number }}
 */
export function importCampaign(state, data) {
  const buildMap = (entries) => {
    const m = new Map();
    for (const entry of (entries ?? [])) {
      const { id, ...rest } = entry;
      m.set(id, { id, ...rest });
    }
    return m;
  };

  if (data.settings) applySettings(state, data.settings);
  let skipped = 0;
  for (const field of KEYED_COLLECTIONS) {
    const { kept, skipped: left } = checkedEntries(field, data[field]);
    skipped += left;
    state[field]?.replace(buildMap(kept));
  }

  const rawFog = data.fog ?? { mode: FOG_MODES.HIDDEN, revealed: [] };
  if (rawFog.mode !== undefined) {
    // Legacy single-map export: restore under active map id or first map.
    const target = state.activeMapId || (state.maps.keys().next().value);
    if (target) {
      const next = new Map(fogSignal.value);
      next.set(target, rawFog);
      fogSignal.value = next;
    }
  } else {
    // Per-map export: restore all entries.
    const next = new Map();
    for (const [mapId, fogState] of Object.entries(rawFog)) {
      next.set(mapId, fogState);
    }
    fogSignal.value = next;
  }
  state.initiative = { ...(data.initiative ?? { active: false, round: 0, current_index: 0, order: [] }) };
  state.drawings = [...(data.drawings ?? [])];
  if (data.activeMapId !== undefined) state.activeMapId = data.activeMapId;
  return { skipped };
}

/**
 * Push the current StateManager content to Matrix in bulk after an
 * `importCampaign`. Routes every write through the facade (updateX,
 * updateSettings, updateFog, updateInitiative) so validation and the
 * Yjs writer path stay consistent with single-entry writes.
 */
export async function syncCampaignToMatrix(state, onProgress) {
  const wait = () => new Promise((resolve) => setTimeout(resolve, 100));
  let step = 0;
  const tick = (label) => { step += 1; onProgress?.(step, label); };

  await state.updateSettings(state.settings);
  await refreshListing(state);
  tick('settings');
  await wait();

  // Import replaces the room, so each Yjs map is made to match the
  // imported collection exactly, stale ids included.
  for (const field of KEYED_COLLECTIONS) {
    _replaceYjsCollection(state, field);
    tick(field);
  }
  await wait();

  // Push all per-map fog entries to Yjs in one transaction.
  state.yjs.doc.transact(() => {
    for (const [mapId, fogState] of fogSignal.value) writeFog(state.yjs, mapId, fogState);
  });
  tick('fog');
  await wait();
  await state.updateInitiative(state.initiative);
  tick('initiative');
  await wait();
  // Drawings live in sm.yjs.drawingsArray (Y.Array). Replace the array
  // contents transactionally so a single Yjs update broadcasts the
  // change instead of the legacy LWW DRAWING state event (which the
  // syncer ignores post-Yjs migration).
  const arr = state.yjs.drawingsArray;
  arr.doc.transact(() => {
    if (arr.length > 0) arr.delete(0, arr.length);
    if (state.drawings.length > 0) arr.push([...state.drawings]);
  });
  state.yjs.clearUndoHistory();
  tick('drawings');
}

function _replaceYjsCollection(state, field) {
  const ymap = state.yjs[`${field}Map`];
  const local = state[field] ?? new Map();
  state.yjs.doc.transact(() => {
    for (const id of [...ymap.keys()]) {
      if (!local.has(id)) ymap.delete(id);
    }
    for (const [id, content] of local) ymap.set(id, content);
  });
}
