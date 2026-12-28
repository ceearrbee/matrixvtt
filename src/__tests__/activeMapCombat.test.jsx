/**
 * Combat start and the attack target list only see tokens on the map
 * the table is looking at.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { openAttackResolveModal } from '../ui/AttackModal.jsx';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { tokensSignal } from '../state/signals.js';
import { rollInitiative } from '../ui/combat/start-combat.js';

function makeUi() {
  const tokens = new Map([
    ['here-a', { id: 'here-a', name: 'Aria', map_id: 'm1' }],
    ['here-b', { id: 'here-b', name: 'Kael', map_id: 'm1' }],
    ['away', { id: 'away', name: 'Faraway', map_id: 'm2' }],
  ]);
  tokensSignal.value = tokens;
  return {
    _toast: vi.fn(),
    _getRollFormula: () => '1d20',
    _expandFormula: (t) => t,
    diceRoller: { roll: () => ({ result: 12, rolls: [12], modifier: 0 }) },
    state: {
      activeMapId: 'm1', roomMapId: 'm1',
      tokens,
      characters: new Map(),
      npcs: new Map(),
      settings: { systemConfig: {} },
      isGM: () => true,
      updateInitiative: vi.fn().mockResolvedValue(undefined),
    },
  };
}

describe('combat on the active map', () => {
  afterEach(() => { closeAllOpenModals(); tokensSignal.value = new Map(); });

  it('starts combat with only the active map\'s tokens', async () => {
    const ui = makeUi();
    await rollInitiative(ui, 'randomize');
    const ids = ui.state.updateInitiative.mock.calls[0][0].order.map((e) => e.token_id);
    expect(ids.sort()).toEqual(['here-a', 'here-b']);
  });

  it('leaves tokens without a sheet out, and says how many before the roll', async () => {
    const ui = makeUi();
    ui.state.characters.set('c1', { name: 'Aria' });
    ui.state.tokens.get('here-a').sheet_id = 'c1';
    await rollInitiative(ui);
    await vi.waitFor(() => expect(document.querySelector('#init-mode-modal').textContent).toContain('1 token without a sheet stays out'));
    await rollInitiative(ui, 'randomize');
    expect(ui.state.updateInitiative.mock.calls[0][0].order.map((e) => e.token_id)).toEqual(['here-a']);
  });

  it('tells the GM to place tokens when the active map has none', async () => {
    const ui = makeUi();
    ui.state.roomMapId = 'empty';
    await rollInitiative(ui, 'randomize');
    expect(ui.state.updateInitiative).not.toHaveBeenCalled();
    expect(ui._toast).toHaveBeenCalled();
  });

  it('says why when the GM looks at a map with tokens and the players map has none', async () => {
    const ui = makeUi();
    Object.assign(ui.state, { roomMapId: 'empty', activeMapId: 'm1', previewMapId: 'm1' });
    await rollInitiative(ui, 'randomize');
    expect(ui.state.updateInitiative).not.toHaveBeenCalled();
    expect(ui._toast).toHaveBeenCalledWith(expect.stringContaining('map your players see'), 'info');
  });

  it('offers attack targets from the active map only', async () => {
    const ui = makeUi();
    await openAttackResolveModal(ui, 'here-a', { name: 'Sword', attack_bonus: 2, damage: '1d6' }, 'here-b');
    const options = [...document.querySelectorAll('option')].map((o) => o.value);
    expect(options).toContain('here-b');
    expect(options).not.toContain('away');
  });
});
