import { describe, it, expect, vi, afterEach } from 'vitest';
import { createMinimalUI } from '../ui/ui-methods.js';
import { ENTITY_TYPES } from '../utils/constants.js';

function placeAs(placerId, character, sheetType = ENTITY_TYPES.PC) {
  const sheet = { id: 'c1', name: 'Aria', hp_current: 9, hp_max: 9, ac: 14, ...character };
  const isNpc = sheetType === ENTITY_TYPES.NPC;
  const state = {
    npcs: new Map(isNpc ? [[sheet.id, sheet]] : []),
    characters: new Map(isNpc ? [] : [[sheet.id, sheet]]),
    tokens: new Map(),
    map: { width_cells: 20, height_cells: 20 },
    activeMapId: 'map-1',
    updateToken: vi.fn(async () => {}),
  };
  const ui = createMinimalUI(state, { isWidgetStub: true, userId: placerId }, null);
  ui._toast = vi.fn();
  return ui.placeSheetOnMap('c1', sheetType).then(() => state.updateToken.mock.calls[0][1]);
}

describe('placing a player character token', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('gives the token to the player the GM assigned the character to', async () => {
    const token = await placeAs('@gm:s', { player_user_id: '@pat:s', claimed_by_user_id: null });
    expect(token.owner_user_id).toBe('@pat:s');
  });

  it('gives the token to the player who claimed the character', async () => {
    const token = await placeAs('@gm:s', { claimed_by_user_id: '@cam:s' });
    expect(token.owner_user_id).toBe('@cam:s');
  });

  it('keeps the placer as owner when nobody holds the character', async () => {
    const token = await placeAs('@gm:s', {});
    expect(token.owner_user_id).toBe('@gm:s');
  });

  it('leaves an NPC token with no owner when no player controls it', async () => {
    const token = await placeAs('@gm:s', { player_user_id: '@pat:s' }, ENTITY_TYPES.NPC);
    expect(token.owner_user_id).toBeNull();
  });

  it('gives an NPC token to the player who controls the NPC', async () => {
    const token = await placeAs('@gm:s', { controlled_by: '@pat:s' }, ENTITY_TYPES.NPC);
    expect(token.owner_user_id).toBe('@pat:s');
  });
});
