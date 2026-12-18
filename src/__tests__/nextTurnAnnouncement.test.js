import { describe, it, expect, vi, beforeEach } from 'vitest';
import { nextTurn } from '../ui/combat/turn-flow.js';
import { saveInitiative } from '../ui/combat/persistence.js';
import { setCombatSetting } from '../utils/combat-settings.js';
import { VTTError, ErrorType } from '../utils/errorHandling.js';

function makeUi({ updateInitiative = vi.fn(async () => {}) } = {}) {
  return {
    _toast: vi.fn(),
    _isMyCombatTurn: () => true,
    chat: { announceTurn: vi.fn(async () => {}) },
    state: {
      isGM: () => true,
      settings: {},
      tokens: new Map([['a', { id: 'a', name: 'A' }], ['b', { id: 'b', name: 'B' }]]),
      initiative: {
        active: true, round: 1, current_index: 1,
        order: [{ token_id: 'a', name: 'A' }, { token_id: 'b', name: 'B' }],
      },
      updateInitiative,
    },
  };
}

beforeEach(() => localStorage.clear());

describe('nextTurn announcing the new turn', () => {
  it('announces when the write lands and auto-announce is on', async () => {
    const ui = makeUi();
    await nextTurn(ui);
    expect(ui.chat.announceTurn).toHaveBeenCalledWith(2, 'A', 'a');
  });

  it('does not announce a turn whose write was refused', async () => {
    const ui = makeUi({
      updateInitiative: vi.fn(async () => {
        throw new VTTError(ErrorType.PERMISSION, 'Only the GM can change that.');
      }),
    });
    await nextTurn(ui);
    expect(ui.chat.announceTurn).not.toHaveBeenCalled();
  });

  it('stays quiet when auto-announce is off', async () => {
    setCombatSetting('auto_announce_round', false);
    const ui = makeUi();
    await nextTurn(ui);
    expect(ui.chat.announceTurn).not.toHaveBeenCalled();
  });
});

describe('saveInitiative', () => {
  it('reports whether the write landed', async () => {
    expect(await saveInitiative(makeUi(), {})).toBe(true);
    const refused = makeUi({
      updateInitiative: vi.fn(async () => {
        throw new VTTError(ErrorType.PERMISSION, 'Only the GM can change that.');
      }),
    });
    expect(await saveInitiative(refused, {})).toBe(false);
  });
});
