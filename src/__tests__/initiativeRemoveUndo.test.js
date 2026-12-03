import { describe, it, expect, vi, beforeEach } from 'vitest';

const toastMock = vi.fn();
vi.mock('sonner', () => ({ toast: (...args) => toastMock(...args) }));

import { removeFromInitiative } from '../ui/combat/initiative.js';

function makeUi() {
  const initiative = {
    active: true, round: 1, current_index: 2,
    order: [{ token_id: 'a', name: 'Ash' }, { token_id: 'b', name: 'Bree' }, { token_id: 'c', name: 'Cole' }],
  };
  return /** @type {any} */ ({
    state: {
      isGM: () => true,
      initiative,
      updateInitiative: vi.fn(async (next) => { Object.assign(initiative, next); }),
      clearInitiative: vi.fn(),
    },
  });
}

beforeEach(() => { toastMock.mockClear(); });

describe('removing a combatant', () => {
  it('offers an undo that puts the combatant back where it was', async () => {
    const ui = makeUi();
    await removeFromInitiative(ui, 'b');
    expect(ui.state.initiative.order.map((e) => e.token_id)).toEqual(['a', 'c']);
    expect(ui.state.initiative.current_index).toBe(1);

    const [message, options] = toastMock.mock.calls[0];
    expect(message).toBe('Bree removed from initiative.');
    expect(options.action.label).toBe('Undo');
    await options.action.onClick();
    expect(ui.state.initiative.order.map((e) => e.token_id)).toEqual(['a', 'b', 'c']);
    expect(ui.state.initiative.current_index).toBe(2);
  });

  it('undo after the last combatant left starts the order again with them', async () => {
    const ui = makeUi();
    ui.state.initiative.order = [{ token_id: 'a', name: 'Ash' }];
    ui.state.initiative.current_index = 0;
    ui.state.clearInitiative = vi.fn(async () => { ui.state.initiative.active = false; ui.state.initiative.order = []; });
    await removeFromInitiative(ui, 'a');
    await toastMock.mock.calls[0][1].action.onClick();
    expect(ui.state.initiative).toMatchObject({ active: true, current_index: 0, order: [{ token_id: 'a' }] });
  });

  it('undo does not add a combatant who is already back in the order', async () => {
    const ui = makeUi();
    await removeFromInitiative(ui, 'b');
    ui.state.initiative.order.push({ token_id: 'b', name: 'Bree' });
    await toastMock.mock.calls[0][1].action.onClick();
    expect(ui.state.initiative.order.filter((e) => e.token_id === 'b')).toHaveLength(1);
  });
});
