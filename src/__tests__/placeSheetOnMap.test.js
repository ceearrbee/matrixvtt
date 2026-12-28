import { describe, it, expect, vi, afterEach } from 'vitest';
import { createMinimalUI } from '../ui/ui-methods.js';
import { ENTITY_TYPES } from '../utils/constants.js';

// placeSheetOnMap must stamp the token with the active map's id. Without
// it the renderer's `token.map_id !== activeId` filter drops the token and
// the token schema rejects the write - the user sees a "placed" toast but
// nothing appears. See src/map/layers/tokens.js and src/utils/schemas/actors.js.

function makeUI({ activeMapId = 'map-1' } = {}) {
  const npc = { id: 'npc-1', name: 'Goblin', hp_current: 7, hp_max: 7, ac: 13 };
  const character = { id: 'char-1', name: 'Aria', hp_current: 32, hp_max: 32, ac: 14, claimed_by_user_id: null };
  const tokens = new Map();
  const state = {
    npcs: new Map([[npc.id, npc]]),
    characters: new Map([[character.id, character]]),
    tokens,
    map: { width_cells: 20, height_cells: 20 },
    activeMapId,
    updateToken: vi.fn(async (id, token) => { tokens.set(id, token); }),
  };
  const widgetManager = { isWidgetStub: true, userId: '@gm:s' };
  const ui = createMinimalUI(state, widgetManager, null);
  ui._toast = vi.fn();
  return { ui, state, tokens };
}

describe('placeSheetOnMap - map_id stamping', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('writes a token whose map_id matches the active map (NPC)', async () => {
    const { ui, state, tokens } = makeUI({ activeMapId: 'map-1' });

    await ui.placeSheetOnMap('npc-1', ENTITY_TYPES.NPC);

    expect(state.updateToken).toHaveBeenCalledTimes(1);
    const [, token] = state.updateToken.mock.calls[0];
    expect(token.map_id).toBe('map-1');
    expect([...tokens.values()][0].map_id).toBe('map-1');
  });

  it('writes a token whose map_id matches the active map (PC)', async () => {
    const { ui, state } = makeUI({ activeMapId: 'map-1' });

    await ui.placeSheetOnMap('char-1', ENTITY_TYPES.PC);

    const [, token] = state.updateToken.mock.calls[0];
    expect(token.map_id).toBe('map-1');
  });

  it('puts a second character beside the first, not on top of it', async () => {
    const { ui, state, tokens } = makeUI();
    state.characters.set('char-2', { id: 'char-2', name: 'Bram' });
    await ui.placeSheetOnMap('char-1', ENTITY_TYPES.PC);
    await ui.placeSheetOnMap('char-2', ENTITY_TYPES.PC);
    const [a, b] = [...tokens.values()];
    expect(Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row))).toBe(1);
  });

  describe('a character among others', () => {
    const at = (col, row, more = {}) => ({ map_id: 'map-1', col, row, size: 1, ...more });
    const place = async (...others) => {
      const { ui, state, tokens } = makeUI();
      others.forEach((t, i) => tokens.set(`t${i}`, t));
      await ui.placeSheetOnMap('char-1', ENTITY_TYPES.PC);
      return state.updateToken.mock.calls[0][1];
    };
    const away = (a, b) => Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));
    const foe = { type: 'npc', disposition: 'hostile' };

    it('lands beside the party, wherever that is', async () => {
      const bram = at(2, 3, { type: 'pc' });
      expect(away(await place(bram), bram)).toBe(1);
    });

    it('takes the side of the party that no foe touches', async () => {
      const [bram, orc] = [at(5, 5, { type: 'pc' }), at(4, 4, foe)];
      const token = await place(bram, orc);
      expect(away(token, bram)).toBe(1);
      expect(away(token, orc)).toBeGreaterThan(1);
    });

    it('stays away from the foes as the first of the party', async () => {
      const orc = at(10, 10, foe);
      expect(away(await place(orc), orc)).toBe(3);
    });

    it('never lands under a large creature', async () => {
      const token = await place(at(9, 9, { type: 'npc', size: 3 }));
      expect(token.col >= 9 && token.col < 12 && token.row >= 9 && token.row < 12).toBe(false);
    });

    it('takes any free cell when foes are everywhere', async () => {
      const token = await place(...[2, 7, 12, 17].flatMap((c) => [2, 7, 12, 17].map((r) => at(c, r, foe))));
      expect(token.col).toBeGreaterThanOrEqual(0);
      expect([2, 7, 12, 17].includes(token.col) && [2, 7, 12, 17].includes(token.row)).toBe(false);
    });
  });

  it('guards when there is no active map: no token written, error toast, no success toast', async () => {
    const { ui, state } = makeUI({ activeMapId: null });

    await ui.placeSheetOnMap('npc-1', ENTITY_TYPES.NPC);

    expect(state.updateToken).not.toHaveBeenCalled();
    expect(ui._toast).toHaveBeenCalledTimes(1);
    const [msg, type] = ui._toast.mock.calls[0];
    expect(msg).toMatch(/no active map/i);
    expect(type).toBe('error');
  });
});
