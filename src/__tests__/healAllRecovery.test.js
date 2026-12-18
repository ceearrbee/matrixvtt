/** Heal all puts every token, and the sheet behind it, back to full under the active ruleset's harm model. */
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { healAll } from '../ui/gm/bulk-ops.js';

vi.mock('../ui/confirm-dialogs.jsx', () => ({
  confirmAsync: vi.fn((_msg, onConfirm) => onConfirm()),
}));

const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));

function makeUi(system, { tokens, characters = [], npcs = [], order = [] }) {
  const state = {
    isGM: () => true,
    settings: { systemConfig: ruleset(system) },
    tokens: new Map(tokens.map((t) => [t.id, t])),
    characters: new Map(characters.map((c) => [c.id, c])),
    npcs: new Map(npcs.map((n) => [n.id, n])),
    initiative: { active: order.length > 0, round: 1, current_index: 0, order },
    updateToken: vi.fn(async (id, v) => { state.tokens.set(id, v); }),
    // Plain functions that read `this`, as StateManager's methods do.
    updateCharacter: vi.fn(async function (id, v) { this.characters.set(id, v); }),
    updateNPC: vi.fn(async function (id, v) { this.npcs.set(id, v); }),
    updateInitiative: vi.fn(async (v) => { state.initiative = v; }),
  };
  return { state, _toast: vi.fn() };
}

const done = (ui, check) => vi.waitFor(check, { timeout: 2000 });

describe('healAll', () => {
  it('clears Fate stress on the token and the named tracks on its sheet', async () => {
    const ui = makeUi('fate', {
      tokens: [{ id: 't1', sheet_id: 'c1', stress: [true, true, false] }],
      characters: [{ id: 'c1', name: 'Mara', stress: { Physical: [true, true, false], Mental: [true, false, false] } }],
    });
    await healAll(ui);
    await done(ui, () => expect(ui.state.characters.get('c1').stress.Mental).toEqual([false, false, false]));
    expect(ui.state.tokens.get('t1').stress).toEqual([false, false, false]);
    expect(ui.state.characters.get('c1').stress.Physical).toEqual([false, false, false]);
  });

  it('zeroes Savage Worlds wounds and lifts Incapacitated from the token', async () => {
    const ui = makeUi('savage-worlds', {
      tokens: [{ id: 't1', sheet_id: 'n1', wounds_count: 4, conditions: ['incapacitated'] }],
      npcs: [{ id: 'n1', name: 'Ogre', wounds_count: 4 }],
    });
    await healAll(ui);
    await done(ui, () => expect(ui.state.npcs.get('n1').wounds_count).toBe(0));
    expect(ui.state.tokens.get('t1')).toMatchObject({ wounds_count: 0, conditions: [] });
  });

  it('refills a pool kept off hp_current', async () => {
    const ui = makeUi('opend6', {
      tokens: [{ id: 't1', sheet_id: 'c1', body_points_current: 2, body_points_max: 20 }],
      characters: [{ id: 'c1', name: 'Ren', body_points_current: 2, body_points_max: 20 }],
    });
    await healAll(ui);
    await done(ui, () => expect(ui.state.characters.get('c1').body_points_current).toBe(20));
    expect(ui.state.tokens.get('t1').body_points_current).toBe(20);
  });

  it('keeps the hit point entries of the fight in step, and leaves spell slots alone', async () => {
    const slots = { 1: { total: 2, used: 2 } };
    const ui = makeUi('dnd5e', {
      tokens: [{ id: 't1', sheet_id: 'c1', hp_current: 3, hp_max: 20 }],
      characters: [{ id: 'c1', name: 'Aria', hp_current: 3, hp_max: 20, spell_slots: slots }],
      order: [{ token_id: 't1', hp_current: 3, hp_max: 20 }],
    });
    await healAll(ui);
    await done(ui, () => expect(ui.state.characters.get('c1').hp_current).toBe(20));
    expect(ui.state.initiative.order[0].hp_current).toBe(20);
    expect(ui.state.characters.get('c1').spell_slots).toEqual(slots);
  });

  it('writes nothing to a sheet that is already whole', async () => {
    const ui = makeUi('dnd5e', {
      tokens: [{ id: 't1', sheet_id: 'c1', hp_current: 3, hp_max: 20 }],
      characters: [{ id: 'c1', name: 'Aria', hp_current: 20, hp_max: 20 }],
    });
    await healAll(ui);
    await done(ui, () => expect(ui.state.tokens.get('t1').hp_current).toBe(20));
    expect(ui.state.updateCharacter).not.toHaveBeenCalled();
  });
});
