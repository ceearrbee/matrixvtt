/**
 * Blank-campaign bootstrap.
 */

import { DEFAULTS, UNRESOLVED_USER_ID } from '../utils/constants.js';
import { DEFAULT_RULESET_SLUG, getGameSystemPresets } from './rulesets.js';
import { seedStarterScene } from './starter-scene.js';

function settingsRecord(sm, name, system) {
  const creatorUserId = sm.widgetManager.userId;
  const gm_user_ids = creatorUserId && creatorUserId !== UNRESOLVED_USER_ID
    ? [creatorUserId]
    : [];
  // systemConfig is resolved from the active ruleset on read; never
  // persisted (matches session-writers.updateSettings). `created_at`
  // and `session_id` were also written here but never read by any
  // production consumer - dropped to avoid orphan settings fields
  // confusing future maintainers (same status `tour_handout_id` had).
  return {
    name,
    system,
    gm_user_ids,
    grid_px: DEFAULTS.GRID_PX,
    active_map_id: null,
  };
}

/** `mapDown` false keeps the seeded map off the table, so the room opens without one. */
export function initBlankCampaign(
  sm, campaignName = 'New Campaign', gameSystem = DEFAULT_RULESET_SLUG, { starterScene = false, mapDown = true } = {},
) {
  sm._clearAllState({ clearYjs: true });
  const mapId = crypto.randomUUID();
  // One Y.Doc transaction so the bridge / transport / verify all see
  // a single coherent update instead of three intermediate states.
  sm.yjs.doc.transact(() => {
    const settings = { ...settingsRecord(sm, campaignName, gameSystem), active_map_id: mapDown ? mapId : null };
    sm.yjs.settingsMap.set('', settings);
    if (starterScene) {
      seedStarterScene(sm.yjs, mapId, getGameSystemPresets()[gameSystem]);
      return;
    }
    sm.yjs.mapsMap.set(mapId, {
      id: mapId, name: 'Empty Map', image_url: null,
      background: { kind: 'tile', tile: DEFAULTS.MAP_TILE, scale: 1 },
      width_cells: 10, height_cells: 10, cell_px: 40,
    });
  });
}
