/**
 * applyRest: the sheet's Rest button. It restores what the active ruleset's
 * harm model says a full recovery restores, and exists only where the ruleset
 * declares a `rest_label`.
 */

import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { applyRest } from '../ui/gm/entity-ops.js';
import { EVENT_TYPES } from '../utils/constants.js';
import { withFacade } from './helpers/withFacade.js';

const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));

function makeUi({ character, charId = 'char-1', system = 'dnd5e', tokens = [], canEdit = true, fighting = false } = {}) {
  const chars = new Map([[charId, character]]);
  return {
    state: withFacade({
      characters: chars,
      tokens: new Map(tokens.map((t) => [t.id, t])),
      settings: { systemConfig: ruleset(system) },
      initiative: { active: fighting, order: [] },
      canEditEntity: () => canEdit,
      getCurrentCharacterId: () => charId,
      getCurrentCharacter: () => chars.get(charId),
      sendStateEvent: vi.fn().mockResolvedValue(undefined),
    }),
    _log: vi.fn(),
    _toast: vi.fn(),
  };
}

describe('applyRest', () => {
  it('waits until the fight is over', async () => {
    const character = { name: 'Aria', hp_current: 10, hp_max: 30 };
    const ui = makeUi({ character, fighting: true });
    await applyRest(ui);
    expect(ui.state.characters.get('char-1').hp_current).toBe(10);
    expect(ui._toast).toHaveBeenCalledWith(expect.stringMatching(/after the fight/));
  });

  it('restores all spell slots to max', async () => {
    const character = {
      name: 'Aria', hp_current: 10, hp_max: 30,
      spell_slots: { '1': { total: 4, used: 3 }, '2': { total: 3, used: 2 } },
    };
    const ui = makeUi({ character });
    await applyRest(ui);
    const updated = ui.state.characters.get('char-1');
    expect(updated.spell_slots['1'].used).toBe(0);
    expect(updated.spell_slots['2'].used).toBe(0);
  });

  it('restores HP to max', async () => {
    const ui = makeUi({ character: { name: 'Aria', hp_current: 5, hp_max: 30, spell_slots: {} } });
    await applyRest(ui);
    expect(ui.state.characters.get('char-1').hp_current).toBe(30);
  });

  it('sends state event with updated character', async () => {
    const ui = makeUi({ character: { name: 'Aria', hp_current: 10, hp_max: 30, spell_slots: {} } });
    await applyRest(ui);
    expect(ui.state.sendStateEvent).toHaveBeenCalledWith(EVENT_TYPES.CHARACTER, 'char-1', expect.objectContaining({ hp_current: 30 }));
  });

  it('logs the rest by its ruleset name and names what it restored', async () => {
    const ui = makeUi({ character: { name: 'Aria', hp_current: 3, hp_max: 30, spell_slots: { 1: { total: 2, used: 1 } } } });
    await applyRest(ui);
    expect(ui._log).toHaveBeenCalledWith('note', 'Aria: Long rest. Restored HP, spell slots.');
  });

  it('says so, and writes nothing, when there is nothing to restore', async () => {
    const ui = makeUi({ character: { name: 'Aria', hp_current: 30, hp_max: 30, spell_slots: {} } });
    await applyRest(ui);
    expect(ui.state.sendStateEvent).not.toHaveBeenCalled();
    expect(ui._toast).toHaveBeenCalledWith('Aria has nothing to restore.');
  });

  it('ends a condition held by the token alone', async () => {
    const token = { id: 't1', sheet_id: 'char-1', hp_current: 30, hp_max: 30, conditions: ['concentration'] };
    const ui = makeUi({ character: { name: 'Aria', hp_current: 30, hp_max: 30, spell_slots: {} }, tokens: [token] });
    await applyRest(ui);
    expect(ui.state.tokens.get('t1').conditions).toEqual([]);
    expect(ui._log).toHaveBeenCalledWith('note', 'Aria: Long rest.');
  });

  it('clears the stress and the bound token of a Fate character', async () => {
    const token = { id: 't1', sheet_id: 'char-1', stress: [true, false, false] };
    const ui = makeUi({
      system: 'fate', tokens: [token],
      character: { name: 'Mara', stress: { Physical: [true, false, false], Mental: [false, false, false] } },
    });
    await applyRest(ui);
    expect(ui.state.characters.get('char-1').stress.Physical).toEqual([false, false, false]);
    expect(ui.state.tokens.get('t1').stress).toEqual([false, false, false]);
    expect(ui._log).toHaveBeenCalledWith('note', 'Mara: End of scene. Restored stress.');
  });

  it('does nothing in a ruleset with no rest_label', async () => {
    const ui = makeUi({ system: 'gurps', character: { name: 'Mara', hp_current: 2, hp_max: 12, fp_current: 1, fp_max: 10 } });
    await applyRest(ui);
    expect(ui.state.sendStateEvent).not.toHaveBeenCalled();
  });

  it('refuses someone who may not edit the character', async () => {
    const ui = makeUi({ character: { name: 'Aria', hp_current: 5, hp_max: 30 }, canEdit: false });
    await applyRest(ui);
    expect(ui.state.sendStateEvent).not.toHaveBeenCalled();
    expect(ui._toast).toHaveBeenCalled();
  });

  it('does nothing when no character is selected', async () => {
    const ui = makeUi({ character: undefined, charId: 'char-1' });
    ui.state.getCurrentCharacter = () => null;
    await applyRest(ui);
    expect(ui.state.sendStateEvent).not.toHaveBeenCalled();
  });
});
