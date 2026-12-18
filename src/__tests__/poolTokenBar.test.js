/** A token bound to a sheet shows the pool bar (Body Points, Harm) before any harm lands. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import * as Y from 'yjs';
import { poolFields } from '../state/rulesets.js';
import { updateNPC } from '../state/writers/entity-writers.js';
import { buildStarterScene } from '../state/starter-scene.js';
import { createMinimalUI } from '../ui/ui-methods.js';
import { ENTITY_TYPES } from '../utils/constants.js';
import opend6 from '../content/rulesets/opend6.json';
import pbta from '../content/rulesets/pbta.json';
import dnd5e from '../content/rulesets/dnd5e.json';

afterEach(() => { document.body.innerHTML = ''; });

describe('poolFields', () => {
  it('names the current and maximum of the ruleset pool', () => {
    expect(poolFields(opend6, { body_points_current: 5, body_points_max: 9 }))
      .toEqual({ body_points_current: 5, body_points_max: 9 });
    expect(poolFields(pbta, { harm_current: 1, harm_max: 6 })).toEqual({ harm_current: 1, harm_max: 6 });
  });

  it('skips a number the sheet does not hold', () => {
    expect(poolFields(opend6, { body_points_max: 9 })).toEqual({ body_points_max: 9 });
  });

  it('is empty when hit points apply', () => {
    expect(poolFields(dnd5e, { hp_current: 3, hp_max: 8 })).toEqual({});
    expect(poolFields(null, { body_points_current: 3 })).toEqual({});
  });
});

describe('placing a sheet on the map', () => {
  it('carries the pool onto the token', async () => {
    const npc = { id: 'npc-1', name: 'Orc', body_points_current: 7, body_points_max: 9 };
    const tokens = new Map();
    const state = {
      npcs: new Map([[npc.id, npc]]), characters: new Map(), tokens,
      map: { width_cells: 20, height_cells: 20 }, activeMapId: 'map-1',
      settings: { systemConfig: opend6 },
      updateToken: vi.fn(async (id, token) => { tokens.set(id, token); }),
    };
    const ui = createMinimalUI(state, { isWidgetStub: true, userId: '@gm:s' }, null);
    ui._toast = vi.fn();
    await ui.placeSheetOnMap('npc-1', ENTITY_TYPES.NPC);
    expect(state.updateToken.mock.calls[0][1]).toMatchObject({ body_points_current: 7, body_points_max: 9 });
  });
});

describe('the starter scene', () => {
  it('gives each foe token the pool of its sheet', () => {
    const { npcs, tokens } = buildStarterScene('map-1', 0, opend6);
    const sheet = npcs[0][1];
    expect(tokens[0][1]).toMatchObject({
      sheet_id: sheet.id, body_points_current: sheet.body_points_current, body_points_max: sheet.body_points_max,
    });
  });
});

describe('saving a sheet', () => {
  function makeSm() {
    const doc = new Y.Doc();
    const tokens = new Map([
      ['t1', { id: 't1', sheet_id: 'npc-1', image_url: null }],
      ['t2', { id: 't2', sheet_id: 'other', image_url: null }],
    ]);
    const tokensMap = { set: vi.fn((id, value) => tokens.set(id, value)) };
    return {
      sm: {
        userId: '@gm:s', powerLevels: { users: { '@gm:s': 100 }, users_default: 0 },
        settings: { systemConfig: opend6 }, tokens, initiative: null,
        yjs: { doc, npcsMap: doc.getMap('npcs'), tokensMap },
      },
      tokensMap,
    };
  }

  it('copies the pool onto the tokens bound to it', async () => {
    const { sm, tokensMap } = makeSm();
    await updateNPC(sm, 'npc-1', { id: 'npc-1', body_points_current: 4, body_points_max: 9 });
    expect(sm.tokens.get('t1')).toMatchObject({ body_points_current: 4, body_points_max: 9 });
    expect(tokensMap.set).toHaveBeenCalledTimes(1);
  });

  it('leaves a token that already shows the pool alone', async () => {
    const { sm, tokensMap } = makeSm();
    sm.tokens.set('t1', { id: 't1', sheet_id: 'npc-1', image_url: null, body_points_current: 4, body_points_max: 9 });
    await updateNPC(sm, 'npc-1', { id: 'npc-1', body_points_current: 4, body_points_max: 9 });
    expect(tokensMap.set).not.toHaveBeenCalled();
  });
});
