/** Players see through the party's tokens, or each through their own. */
import { describe, it, expect, afterEach } from 'vitest';
import { paintVision } from '../map/layers/fog.js';
import { viewAsPlayerSignal } from '../state/ui-signals.js';
import { ENTITY_TYPES } from '../utils/constants.js';

const GM = '@gm:m';
const MARA = '@mara:m';
const PIP = '@pip:m';
const { PC, NPC } = ENTITY_TYPES;
// One token per column, so an origin's column names the token.
const token = (id, col, type, owner_user_id) => [id, { id, col, row: 0, type, owner_user_id, map_id: 'm1', vision_radius: 30 }];
const TOKENS = [
  token('mara', 1, PC, MARA),
  token('pip', 2, PC, PIP),
  token('pip-wolf', 3, NPC, PIP),
  token('gm-hero', 4, PC, GM),
  token('ogre', 5, NPC, null),
  token('gm-ogre', 6, NPC, GM),
];
const PARTY = ['mara', 'pip', 'pip-wolf', 'gm-hero'];

/** Which tokens the viewer sees through. */
function seenThrough(me, settings, tokens = TOKENS) {
  const columns = new Set();
  const noop = () => {};
  const ctx = {
    arc: (x) => columns.add(Math.floor(x / 40)),
    save: noop, restore: noop, beginPath: noop, moveTo: noop, lineTo: noop,
    closePath: noop, rect: noop, clip: noop, fill: noop, fillRect: noop,
  };
  paintVision(ctx, /** @type {any} */ ({
    state: {
      activeMapId: 'm1', map: { width_cells: 10, height_cells: 10, cell_px: 40 },
      tokens: new Map(tokens), walls: new Map(), lights: new Map(), settings,
      isGM: () => me === GM, widgetManager: { userId: me }, powerLevels: { users: { [GM]: 100 } },
    },
  }));
  return tokens.filter(([, t]) => columns.has(t.col)).map(([id]) => id);
}

afterEach(() => { viewAsPlayerSignal.value = false; });

describe('whose sight a player has', () => {
  it('is the whole party\'s by default, and never a monster\'s', () => {
    expect(seenThrough(MARA, {})).toEqual(PARTY);
    expect(seenThrough(MARA, { share_sight: true })).toEqual(PARTY);
  });

  it('is only their own tokens\' when the GM turns sharing off', () => {
    expect(seenThrough(MARA, { share_sight: false })).toEqual(['mara']);
    expect(seenThrough(PIP, { share_sight: false })).toEqual(['pip', 'pip-wolf']);
  });

  it('is the party\'s for a player with no token that sees, or the map would have no darkness', () => {
    expect(seenThrough('@guest:m', { share_sight: false })).toEqual(PARTY);
    const blind = TOKENS.map(([id, t]) => [id, id === 'mara' ? { ...t, vision_radius: 0 } : t]);
    expect(seenThrough(MARA, { share_sight: false }, blind)).toEqual(['pip', 'pip-wolf', 'gm-hero']);
  });

  it('is the party\'s for a GM who looks as a player', () => {
    viewAsPlayerSignal.value = true;
    expect(seenThrough(GM, { share_sight: false })).toEqual(PARTY);
  });
});
