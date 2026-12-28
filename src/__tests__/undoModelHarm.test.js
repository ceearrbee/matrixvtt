/** Undo and redo of damage that is not hit points give the sheet its old and new numbers. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { applyDamage } from '../map/actions/combat.js';
import { undoDrawing, redoDrawing } from '../state/writers/world-writers.js';
import { updateCharacter, updateNPC, updateToken } from '../state/writers/entity-writers.js';
import { YjsManager } from '../state/YjsManager.js';
import fate from '../content/rulesets/fate.json';
import opend6 from '../content/rulesets/opend6.json';
import savageWorlds from '../content/rulesets/savage-worlds.json';

vi.mock('../ui/notifications.js', () => ({ toast: vi.fn() }));

let yjs;
beforeEach(() => { yjs = new YjsManager('!room:test'); });
afterEach(() => { yjs.destroy(); });

function setup(systemConfig, sheet, { npc = false, token = {} } = {}) {
  const sm = /** @type {any} */ ({
    yjs,
    settings: { systemConfig },
    tokens: yjs.tokensMap, characters: yjs.charactersMap, npcs: yjs.npcsMap,
    powerLevels: { users: { '@gm:s': 100 } }, userId: '@gm:s',
    sendRoomEvent: async () => {},
  });
  sm.updateToken = (id, v) => updateToken(sm, id, v);
  sm.updateCharacter = (id, v) => updateCharacter(sm, id, v);
  sm.updateNPC = (id, v) => updateNPC(sm, id, v);
  const sheets = npc ? yjs.npcsMap : yjs.charactersMap;
  sheets.set('s1', { id: 's1', name: 'Mara', ...sheet });
  yjs.tokensMap.set('t1', { id: 't1', name: 'Mara', sheet_id: 's1', image_url: null, ...token });
  yjs.undoManager.stopCapturing();
  return { sm, mr: /** @type {any} */ ({ state: sm }), sheet: () => sheets.get('s1') };
}

describe('undo after damage that is not hit points', () => {
  it('unticks the stress box and keeps the box that was ticked before', async () => {
    const before = { Physical: [true, false, false], Mental: [true, false] };
    const { sm, mr, sheet } = setup(fate, { stress: before });
    await applyDamage(mr, 't1', 2);
    expect(sheet().stress.Physical).toEqual([true, true, false]);
    undoDrawing(sm);
    expect(sheet().stress).toEqual(before);
    redoDrawing(sm);
    expect(sheet().stress).toEqual({ ...before, Physical: [true, true, false] });
  });

  it('takes the wounds off an NPC and brings them back on redo', async () => {
    const { sm, mr, sheet } = setup(savageWorlds, { toughness: 5, wounds_count: 1, wounds_max: 3 }, { npc: true });
    await applyDamage(mr, 't1', 9);
    expect(sheet().wounds_count).toBe(2);
    undoDrawing(sm);
    expect(sheet().wounds_count).toBe(1);
    expect(yjs.tokensMap.get('t1').conditions ?? []).toEqual([]);
    redoDrawing(sm);
    expect(sheet().wounds_count).toBe(2);
  });

  it('gives Body Points back', async () => {
    const { sm, mr, sheet } = setup(opend6, { body_points_current: 20, body_points_max: 30 });
    await applyDamage(mr, 't1', 7);
    expect(sheet().body_points_current).toBe(13);
    undoDrawing(sm);
    expect(sheet().body_points_current).toBe(20);
    redoDrawing(sm);
    expect(sheet().body_points_current).toBe(13);
  });

  it('leaves a sheet that was edited after the hit', async () => {
    const { sm, mr, sheet } = setup(savageWorlds, { toughness: 5, wounds_count: 1, wounds_max: 3 });
    await applyDamage(mr, 't1', 9);
    yjs.charactersMap.set('s1', { ...sheet(), wounds_count: 0 });
    undoDrawing(sm);
    expect(sheet().wounds_count).toBe(0);
  });
});
