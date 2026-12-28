/** One small room per other ruleset: its ready characters, its starter foes, one map and a running fight. */
import ready from '../../../src/content/ready-characters.json' with { type: 'json' };
import { getGameSystemPresets, poolFields } from '../../../src/state/rulesets.js';
import { campaignFile } from './index.js';

const TILES = ['cobble', 'dirt', 'ice', 'marble', 'moss', 'sand', 'snow', 'wood-plank'];
const GRIDS = ['square', 'hex_pointy', 'hex_flat'];
const MAP_ID = 'map-small';

const hitPoints = (hp) => (hp === undefined ? {} : { hp_max: hp, hp_current: hp });

function actorsOf(system, systemConfig, users) {
  const owners = [users.player1, users.player2];
  const characters = ready[system].map(({ name, fields }, i) => ({
    ...fields, ...hitPoints(fields.hp_max), id: `chr-${i}`, name, type: 'pc', player_user_id: owners[i] ?? null,
    inventory_ids: [],
  }));
  const npcs = systemConfig.starter_npcs.map(({ name, hp, notes, fields }, i) => ({
    ...fields, ...hitPoints(hp), id: `npc-${i}`, name, type: 'npc', is_hidden: false, notes,
  }));
  return { characters, npcs };
}

function tokenOf(systemConfig, actor, col, row) {
  const pc = actor.type === 'pc';
  return {
    id: `tok-${actor.id}`, map_id: MAP_ID, sheet_id: actor.id, name: actor.name, type: actor.type, col, row, size: 1,
    visible: true, conditions: [], image_url: null, disposition: pc ? 'friendly' : 'hostile',
    color: pc ? '#185FA5' : '#993C1D', owner_user_id: actor.player_user_id ?? null,
    ...hitPoints(actor.hp_max), ...poolFields(systemConfig, actor), ...(actor.ac === undefined ? {} : { ac: actor.ac }),
  };
}

function smallRoom([system, systemConfig], index, users) {
  const { characters, npcs } = actorsOf(system, systemConfig, users);
  const tokens = [
    ...characters.map((c, i) => tokenOf(systemConfig, c, 3, 2 + i * 2)),
    ...npcs.map((n, i) => tokenOf(systemConfig, n, 8, 3 + i * 3)),
  ];
  const order = tokens.map((t, i) => ({ id: `init-${t.id}`, token_id: t.id, character_id: t.sheet_id, name: t.name, initiative: 20 - i }));
  return campaignFile(`Showcase: ${systemConfig.meta.name}`, system, users.gm, MAP_ID, {
    maps: [{
      id: MAP_ID, name: 'The Old Cellar', image_url: null, width_cells: 14, height_cells: 11, cell_px: 40,
      background: { kind: 'tile', tile: TILES[index % TILES.length], scale: 1 },
    }],
    characters, npcs, tokens, fog: { [MAP_ID]: { mode: 'visible', revealed: [] } },
    initiative: { active: true, round: 1, current_index: 0, order },
  }, { grid_type: GRIDS[index % GRIDS.length] });
}

export function buildSmallRooms({ users }) {
  return Object.entries(getGameSystemPresets())
    .filter(([system]) => system !== 'dnd5e')
    .map((preset, index) => smallRoom(preset, index, users));
}
