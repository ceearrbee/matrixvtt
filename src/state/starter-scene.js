/**
 * The optional sample room a GM can start a campaign with. NPCs carry only
 * a name, hit points and notes unless the ruleset ships `starter_npcs`, in
 * which case two sample foes with that system's own stats replace them.
 */

import { STARTER_SCENE } from '../content/starter-scene.js';
import { DEFAULTS, ENTITY_TYPES } from '../utils/constants.js';
import { FOG_MODES, TOKEN_COLORS } from '../utils/ui-constants.js';
import { writeFog } from './fog-store.js';
import { poolFields } from './rulesets.js';

function revealedWestColumns(columns, rows) {
  const cells = [];
  for (let col = 0; col < columns; col++) {
    for (let row = 0; row < rows; row++) cells.push(`${col},${row}`);
  }
  return cells;
}

function genericNpcs(npcs) {
  return npcs.map(({ name, hp, col, row, notes }) => ({ name, hp, col, row, notes, fields: {} }));
}

function rulesetFoes(entries, cells) {
  return entries.slice(0, cells.length).map(({ name, hp, notes = '', fields = {} }, i) => ({
    name, hp, notes, fields, col: cells[i].col, row: cells[i].row,
  }));
}

function sampleNpcs(systemConfig) {
  const entries = systemConfig?.starter_npcs;
  if (Array.isArray(entries) && entries.length > 0) return rulesetFoes(entries, STARTER_SCENE.foeCells);
  return genericNpcs(STARTER_SCENE.npcs);
}

function hitPoints(npc) {
  return npc.hp === undefined ? {} : { hp_max: npc.hp, hp_current: npc.hp };
}

function armorClass(npc) {
  return typeof npc.fields.ac === 'number' ? { ac: npc.fields.ac } : {};
}

export function buildStarterScene(mapId, now = Date.now(), systemConfig = null) {
  const { map, revealedColumns, handout, pin } = STARTER_SCENE;
  const npcs = sampleNpcs(systemConfig);

  const pinId = crypto.randomUUID();
  const npcRecords = npcs.map((npc) => ({ id: crypto.randomUUID(), npc }));
  return {
    map: {
      id: mapId, name: map.name, image_url: null,
      background: { kind: 'tile', tile: map.tile, scale: 1 },
      width_cells: map.widthCells, height_cells: map.heightCells, cell_px: DEFAULTS.GRID_PX,
    },
    fog: { mode: FOG_MODES.HIDDEN, revealed: revealedWestColumns(revealedColumns, map.heightCells) },
    npcs: npcRecords.map(({ id, npc }) => [id, {
      ...npc.fields, id, type: ENTITY_TYPES.NPC, name: npc.name,
      ...hitPoints(npc), is_hidden: false, notes: npc.notes,
    }]),
    tokens: npcRecords.map(({ id: npcId, npc }) => {
      const id = crypto.randomUUID();
      return [id, {
        id, name: npc.name, type: ENTITY_TYPES.NPC, map_id: mapId,
        color: TOKEN_COLORS.NPC_DEFAULT, col: npc.col, row: npc.row,
        ...hitPoints(npc), ...poolFields(systemConfig, npc.fields), ...armorClass(npc), size: 1, conditions: [],
        sheet_id: npcId, image_url: null, owner_user_id: null,
      }];
    }),
    handout: [crypto.randomUUID(), {
      title: handout.title, content: handout.content, image_url: null,
      visible_to_players: false, created_at: now,
    }],
    pin: [pinId, {
      id: pinId, map_id: mapId, col: pin.col, row: pin.row, label: pin.label,
      color: TOKEN_COLORS.PIN_DEFAULT, gm_only: true,
    }],
  };
}

export function seedStarterScene(yjs, mapId, systemConfig = null) {
  const scene = buildStarterScene(mapId, Date.now(), systemConfig);
  yjs.mapsMap.set(mapId, scene.map);
  writeFog(yjs, mapId, scene.fog);
  for (const [id, npc] of scene.npcs) yjs.npcsMap.set(id, npc);
  for (const [id, token] of scene.tokens) yjs.tokensMap.set(id, token);
  yjs.handoutsMap.set(scene.handout[0], scene.handout[1]);
  yjs.pinsMap.set(scene.pin[0], scene.pin[1]);
}
