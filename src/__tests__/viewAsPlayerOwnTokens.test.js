/** A GM looking as a player sees a player's own token through the fog, as that player does. The sight setting's hint says what the fog draws. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { viewAsPlayerSignal } from '../state/ui-signals.js';
import { fogSignal } from '../state/signals.js';
import { tokenHitSkip } from '../map/view-as-player.js';
import { paintFog } from '../map/layers/fog.js';
import { FOG_MODES } from '../utils/ui-constants.js';

const GM = '@gm:x';
const PLAYER = '@pip:x';
const TOKENS = {
  pc: { id: 'pc', map_id: 'm1', owner_user_id: PLAYER, col: 5, row: 5 },
  pcHidden: { id: 'pcHidden', map_id: 'm1', owner_user_id: PLAYER, col: 6, row: 6, visible: false },
  monster: { id: 'monster', map_id: 'm1', owner_user_id: GM, col: 4, row: 4 },
  npc: { id: 'npc', map_id: 'm1', col: 3, row: 3 },
};

const state = (extra = {}) => ({
  isGM: () => true, activeMapId: 'm1', powerLevels: { users: { [GM]: 100 } }, widgetManager: { userId: GM },
  map: { width_cells: 10, height_cells: 10, cell_px: 40 }, fog: { mode: FOG_MODES.HIDDEN, revealed: [] },
  tokens: new Map(Object.entries(TOKENS)), ...extra,
});

beforeEach(() => {
  viewAsPlayerSignal.value = true;
  fogSignal.value = new Map([['m1', { mode: FOG_MODES.HIDDEN, revealed: [] }]]);
});
afterEach(() => {
  viewAsPlayerSignal.value = false;
  fogSignal.value = new Map();
});

describe('hit tests as a player', () => {
  it('keep a player-owned token in the fog and skip what no player could see', () => {
    const skip = tokenHitSkip({ state: state() });
    expect(Object.fromEntries(Object.entries(TOKENS).map(([id, t]) => [id, skip(t)]))).toEqual({
      pc: false, pcHidden: false, monster: true, npc: true,
    });
  });
});

describe('fog as a player', () => {
  const holes = (mr) => {
    const rects = [];
    paintFog({ fillStyle: '', beginPath() {}, rect: (...r) => rects.push(r), fill() {} }, mr);
    return rects.slice(1).map(([x, y]) => `${x / 40},${y / 40}`);
  };

  it('is cut away under a token a player owns, and under no other', () => {
    expect(holes({ state: state() }).sort()).toEqual(['5,5', '6,6']);
  });

  it('is not cut in the GM view, where the fog is see-through anyway', () => {
    viewAsPlayerSignal.value = false;
    expect(holes({ state: state() })).toEqual([]);
  });
});
