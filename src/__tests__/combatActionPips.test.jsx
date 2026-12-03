/**
 * Action pips rendered twice for the current combatant: in the turn
 * order row and again under an "Action economy" heading in the combat
 * tab. The row keeps them and the tab copy is gone.
 *
 * The GM tools Combat tab is gone too. On a phone the map-edge strip is
 * hidden and the combat tab is the only combat surface, so End combat
 * lives there for the GM.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { CombatTab } from '../ui/CombatTab.jsx';
import { initiativeSignal, tokensSignal } from '../state/signals.js';
import { DEFAULT_ACTION_ECONOMY } from '../utils/constants.js';

function makeUi(systemConfig) {
  return /** @type {any} */ ({
    state: {
      isGM: () => true,
      initiative: {
        active: true, round: 1, current_index: 0,
        order: [{ id: 'e1', token_id: 'tok-1', name: 'Aria', hp_current: 9, hp_max: 12 }],
      },
      tokens: new Map([['tok-1', { id: 'tok-1', name: 'Aria' }]]),
      characters: new Map(), npcs: new Map(), items: new Map(), spells: new Map(),
      settings: { systemConfig },
    },
    _isMyCombatTurn: () => true,
    toggleCombatAction: vi.fn(),
    nextTurn: vi.fn(),
    prevTurn: vi.fn(),
    endCombat: vi.fn(),
  });
}

beforeEach(() => {
  initiativeSignal.value = { active: true, round: 1, current_index: 0, order: [] };
  tokensSignal.value = new Map();
});
afterEach(cleanup);

describe('action pips', () => {
  it('render once per action, in the turn order row', () => {
    const { container } = render(h(CombatTab, { ui: makeUi({}) }));
    const pips = container.querySelectorAll('.combat-tab__order .ie__action-pip');
    expect(pips).toHaveLength(DEFAULT_ACTION_ECONOMY.length);
    expect(container.querySelectorAll('.ie__action-pip')).toHaveLength(DEFAULT_ACTION_ECONOMY.length);
  });

  it('leave no second copy or heading in the combat tab body', () => {
    const { container } = render(h(CombatTab, { ui: makeUi({}) }));
    expect(container.querySelector('.combat-economy-row')).toBeNull();
    expect(container.querySelector('.combat-economy-pip')).toBeNull();
    expect(container.textContent).not.toContain('Action economy');
  });

  it('toggle through the ui when the row pip is clicked', () => {
    const ui = makeUi({});
    const { container } = render(h(CombatTab, { ui }));
    fireEvent.click(container.querySelector('.ie__action-pip'));
    expect(ui.toggleCombatAction).toHaveBeenCalledWith(DEFAULT_ACTION_ECONOMY[0].key);
  });

  it('are absent from the row when the ruleset declares no action economy', () => {
    const { container } = render(h(CombatTab, { ui: makeUi({ action_economy: [] }) }));
    expect(container.querySelector('.ie__action-pip')).toBeNull();
  });

  it('leave no stylesheet rule behind for the removed copy', () => {
    const css = readFileSync(resolve(import.meta.dirname, '../styles.css'), 'utf8');
    expect(css).not.toContain('.combat-economy');
  });
});

describe('End combat in the combat tab', () => {
  it('is a button for the GM that ends combat', () => {
    const ui = makeUi({});
    const { container } = render(h(CombatTab, { ui }));
    const btn = container.querySelector('[data-action="end-combat"]');
    expect(btn.textContent).toBe('End combat');
    fireEvent.click(btn);
    expect(ui.endCombat).toHaveBeenCalledTimes(1);
  });

  it('is absent for a player on their own turn', () => {
    const ui = makeUi({});
    ui.state.isGM = () => false;
    const { container } = render(h(CombatTab, { ui }));
    expect(container.querySelector('[data-action="end-combat"]')).toBeNull();
  });
});
