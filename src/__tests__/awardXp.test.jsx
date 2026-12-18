/** The GM awards XP from the sheet, and enough of it raises the level. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, fireEvent, cleanup } from '@testing-library/preact';
import { CharacterSheet } from '../ui/CharacterSheet.jsx';
import { adjustXP } from '../ui/gm/entity-ops.js';
import dnd5e from '../content/rulesets/dnd5e.json';
import fate from '../content/rulesets/fate.json';

function makeUi({ isGM = true, systemConfig = /** @type {any} */ (dnd5e) } = {}) {
  const character = { id: 'c1', type: 'pc', name: 'Aria', level: 1, xp_current: 0, attributes: {} };
  const ui = /** @type {any} */ ({
    widgetManager: { userId: '@me:hs' },
    _toast: vi.fn(),
    state: {
      isGM: () => isGM,
      canEditEntity: () => true,
      getCurrentCharacter: () => character,
      getCurrentCharacterId: () => 'c1',
      hasTokenForSheet: () => true,
      updateCharacter: vi.fn().mockResolvedValue(undefined),
      characters: new Map([['c1', character]]),
      npcs: new Map(), items: new Map(), spells: new Map(), tokens: new Map(),
      settings: { systemConfig },
      roomMembers: [],
    },
  });
  ui._calcModifier = (v) => v;
  ui.adjustXP = (id, amount) => adjustXP(ui, id, amount);
  return ui;
}

const awardForm = (c) => c.querySelector('form.award-xp');

afterEach(cleanup);

describe('awarding XP from the character sheet', () => {
  it('raises the level when the total crosses the ruleset threshold', () => {
    const ui = makeUi();
    const { container, getByLabelText } = render(h(CharacterSheet, { ui }));

    fireEvent.input(getByLabelText(/^Award XP/), { target: { value: '300' } });
    fireEvent.submit(awardForm(container));

    expect(ui.state.updateCharacter).toHaveBeenCalledWith('c1',
      expect.objectContaining({ xp_current: 300, level: 2, xp_next_level: 900 }));
  });

  it('writes nothing for a blank amount', () => {
    const ui = makeUi();
    const { container } = render(h(CharacterSheet, { ui }));
    fireEvent.submit(awardForm(container));
    expect(ui.state.updateCharacter).not.toHaveBeenCalled();
  });

  it('is hidden from players and in a system without XP levels', () => {
    expect(awardForm(render(h(CharacterSheet, { ui: makeUi({ isGM: false }) })).container)).toBeNull();
    cleanup();
    expect(awardForm(render(h(CharacterSheet, { ui: makeUi({ systemConfig: fate }) })).container)).toBeNull();
  });
});
