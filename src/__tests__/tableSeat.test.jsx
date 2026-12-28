/** The front of the desk: dice tray, turn marker, beads and the full sheet. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup, act, fireEvent } from '@testing-library/preact';

vi.mock('../ui/RightCompanion.jsx', () => ({
  RightCompanion: (p) => h('aside', { 'data-stub': 'companion', 'data-bare': String(!!p.bare) }, h('button', null, 'Inside')),
}));

const { DiceRow } = await import('../ui/table/DiceRow.jsx');
const { DiceOverlay } = await import('../ui/table/DiceOverlay.jsx');
const { FullSheet, useFullSheet } = await import('../ui/table/FullSheet.jsx');
const { initiativeSignal, charactersSignal, tokensSignal } = await import('../state/signals.js');
const { companionCollapsedSignal, fullSheetOpenSignal, rollVisibilitySignal } = await import('../state/ui-signals.js');
const { switchTab } = await import('../ui/tab-navigation.js');
const { VTT_EVENTS, TABS } = await import('../utils/constants.js');

const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));
const MARA = {
  id: 'c-1', type: 'pc', name: 'Mara', class_level: 'Ranger 3', player_user_id: '@me:m',
  hp_current: 9, hp_max: 12, attributes: { str: 16 }, fate_points: 2, fate_max: 5,
};

function makeUi({ isGM = false, system = 'dnd5e', character = MARA, turnOf = null, mine = false, conditions = [] } = {}) {
  const tokens = new Map([
    ['t-mara', { id: 't-mara', name: 'Mara', sheet_id: 'c-1', owner_user_id: '@me:m', color: '#336699', conditions, map_id: 'm-1' }],
    ['t-rat', { id: 't-rat', name: 'Rat', owner_user_id: '@gm:m' }],
  ]);
  const initiative = turnOf
    ? { active: true, round: 2, current_index: 0, order: [{ token_id: turnOf, name: tokens.get(turnOf).name }, { token_id: 't-mara', name: 'Mara' }] }
    : { active: false, order: [] };
  initiativeSignal.value = initiative;
  charactersSignal.value = new Map(character ? [[character.id, character]] : []);
  tokensSignal.value = tokens;
  return /** @type {any} */ ({
    state: {
      isGM: () => isGM, tokens, initiative, characters: charactersSignal.value, npcs: new Map(), items: new Map(), spells: new Map(),
      maps: new Map(), handouts: new Map(), pages: new Map(),
      map: { id: 'm-1' }, fog: {}, selectedToken: null, getCurrentCharacter: () => null,
      canEditEntity: (c) => isGM || c.player_user_id === '@me:m',
      widgetManager: { userId: '@me:m' }, settings: { systemConfig: ruleset(system) },
    },
    widgetManager: { userId: '@me:m' }, mapRenderer: { showConditionDialog: vi.fn(), removeCondition: vi.fn() },
    _isMyCombatTurn: () => mine, nextTurn: vi.fn(async () => {}), toggleCombatAction: vi.fn(),
    rollDice: vi.fn(), patchEntity: vi.fn(), switchTab: vi.fn(), selectCharacterById: vi.fn(), selectNPCById: vi.fn(),
  });
}
/** The front row of the desk and the thrown dice, as the shell puts them. */
const place = (ui) => h('div', null, [h(DiceRow, { ui }), h(DiceOverlay, { ui })]);
const mount = (opts) => {
  const ui = makeUi(opts);
  return { ui, ...render(place(ui)) };
};
const roll = (detail) => act(() => {
  window.dispatchEvent(new CustomEvent(VTT_EVENTS.DICE_ROLL_RESULT, { detail: { modifiers: 0, label: '', visibility: 'public', ...detail } }));
});

beforeEach(() => { companionCollapsedSignal.value = true; });
afterEach(() => {
  cleanup();
  initiativeSignal.value = { active: false, order: [] };
  charactersSignal.value = new Map();
  tokensSignal.value = new Map();
  companionCollapsedSignal.value = false;
  rollVisibilitySignal.value = 'public';
});

describe('dice tray', () => {
  it('throws one die on one press', () => {
    const { ui, getByRole } = mount();
    fireEvent.click(getByRole('button', { name: 'Roll d6' }));
    expect(ui.rollDice.mock.calls).toEqual([['1d6']]);
  });

  it('has a button for the check of a system that rolls several dice', () => {
    const { ui, getByRole } = mount({ system: 'fate' });
    fireEvent.click(getByRole('button', { name: 'Roll 4dF' }));
    expect(ui.rollDice).toHaveBeenCalledWith('4dF');
  });

  it('builds a pool under Options and throws it with one Roll', () => {
    const { ui, getByRole, findByRole } = mount();
    fireEvent.click(getByRole('button', { name: 'Options' }));
    return findByRole('button', { name: 'Add d6' }).then((add) => {
      fireEvent.click(add);
      fireEvent.click(getByRole('button', { name: 'Add d6' }));
      fireEvent.click(getByRole('button', { name: 'Roll 2d6' }));
      expect(ui.rollDice.mock.calls).toEqual([['2d6']]);
    });
  });

  it('names the last roll, as the check total when a system has one', () => {
    const { container } = mount();
    roll({ expression: '4dF', results: [1, 0, 1, 0], modifiers: 2, total: 4, label: 'Notice', check: { total: 5 } });
    expect(container.querySelector('.dice-tray__last').textContent).toBe('Last: 5');
    expect(container.querySelector('[role="status"]').textContent).toBe('Notice: 5. 4dF (1, 0, 1, 0).');
    expect(container.querySelector('.dice-tray').style.getPropertyValue('--die')).toBe('#336699');
  });

  it('names who sees the roll only when that is not everyone', () => {
    const { container } = mount();
    const tray = container.querySelector('.dice-tray');
    expect(tray.textContent).not.toContain('Everyone');
    act(() => { rollVisibilitySignal.value = 'hidden'; });
    expect(tray.textContent).toContain('GM only');
  });
});

describe('turn marker and beads', () => {
  const marker = (c) => c.querySelector('.turn-marker');

  it('is absent outside a fight', () => {
    expect(marker(mount().container)).toBeNull();
  });

  it('ends the turn once, however often it is pressed before the save lands', () => {
    const { ui, getByRole } = mount({ turnOf: 't-mara', mine: true });
    const button = getByRole('button', { name: 'End turn' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(ui.nextTurn).toHaveBeenCalledTimes(1);
  });

  it('names who has the turn to a waiting player, who cannot end it', () => {
    const { ui, container } = mount({ turnOf: 't-rat' });
    expect(marker(container).textContent).toContain('Rat');
    expect(marker(container).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(marker(container));
    expect(ui.nextTurn).not.toHaveBeenCalled();
  });

  it('lets the GM end a player turn', () => {
    const ui = makeUi({ isGM: true, turnOf: 't-mara' });
    ui.state.widgetManager.userId = '@gm:m';
    const { getByRole } = render(place(ui));
    fireEvent.click(getByRole('button', { name: 'Next turn' }));
    expect(ui.nextTurn).toHaveBeenCalledTimes(1);
  });

  it('spends a bead on a press, and only for whoever has the turn', () => {
    const mine = mount({ turnOf: 't-mara', mine: true });
    fireEvent.click(mine.getByRole('button', { name: 'Reaction' }));
    expect(mine.ui.toggleCombatAction).toHaveBeenCalledWith('reaction_used');
    cleanup();
    const waiting = mount({ turnOf: 't-rat' });
    expect(waiting.container.querySelectorAll('button.turn-bead')).toHaveLength(0);
    expect(waiting.container.querySelectorAll('.turn-bead')).toHaveLength(3);
  });

  it('shows the points a system spends as beads, with no action beads', () => {
    const { ui, container, getByRole } = mount({ system: 'fate', turnOf: 't-mara', mine: true });
    expect(container.querySelector('.turn-bead')).toBeNull();
    const beads = [...container.querySelectorAll('.pool-beads i')].map((b) => b.dataset.spent);
    expect(beads).toEqual(['false', 'false', 'true', 'true', 'true']);
    fireEvent.click(getByRole('button', { name: 'Decrease Fate Points' }));
    expect(ui.patchEntity).toHaveBeenCalledWith('c-1', { fate_points: 1 });
  });
});

describe('full sheet', () => {
  function Host({ ui }) {
    const open = useFullSheet(ui);
    return h('div', null, [h('button', { id: 'opener' }, 'Open'), open && h(FullSheet, { ui })]);
  }
  const panel = (c) => c.querySelector('.full-sheet');

  it('opens when anything asks for a sheet tab, takes focus, and gives it back on Escape', () => {
    const ui = makeUi();
    const { container, unmount } = render(h(Host, { ui }));
    expect(panel(container)).toBeNull();
    /** @type {HTMLElement} */ (container.querySelector('#opener')).focus();
    act(() => switchTab(ui, TABS.NPC));
    expect(fullSheetOpenSignal.value).toBe(true);
    expect(container.querySelector('[data-stub="companion"]').dataset.bare).toBe('true');
    expect(document.activeElement).toBe(panel(container));
    fireEvent.keyDown(panel(container), { key: 'Escape' });
    expect(panel(container)).toBeNull();
    expect(document.activeElement.id).toBe('opener');
    unmount();
    expect(companionCollapsedSignal.value).toBe(false);
  });
});

describe('dice tray ergonomics', () => {
  it('shows inline Adv and Dis buttons when the ruleset supports them', () => {
    const ui = makeUi();
    ui.state.settings.systemConfig = {
      ...ui.state.settings.systemConfig,
      rolls: { advantage: '2d20kh1', disadvantage: '2d20kl1' },
    };
    ui.rollWithAdvantage = vi.fn();
    ui.rollWithDisadvantage = vi.fn();
    const { getByRole } = render(place(ui));
    fireEvent.click(getByRole('button', { name: 'Roll with advantage' }));
    fireEvent.click(getByRole('button', { name: 'Roll with disadvantage' }));
    expect(ui.rollWithAdvantage).toHaveBeenCalledTimes(1);
    expect(ui.rollWithDisadvantage).toHaveBeenCalledTimes(1);
  });

  it('gives GMs an inline Secret toggle synced with rollVisibilitySignal', () => {
    const ui = makeUi({ isGM: true });
    ui.state.widgetManager.userId = '@gm:m';
    ui.setRollVisibility = vi.fn((mode) => { rollVisibilitySignal.value = mode; });
    const { getByRole } = render(place(ui));
    const secretBtn = getByRole('button', { name: 'Roll in secret (GM only)' });
    expect(secretBtn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(secretBtn);
    expect(ui.setRollVisibility).toHaveBeenCalledWith('hidden');
    expect(secretBtn.getAttribute('aria-pressed')).toBe('true');
    rollVisibilitySignal.value = 'public';
  });

  it('goes back to the audience it had before Secret', () => {
    const ui = makeUi({ isGM: true });
    ui.state.widgetManager.userId = '@gm:m';
    ui.setRollVisibility = vi.fn((mode) => { rollVisibilitySignal.value = mode; });
    rollVisibilitySignal.value = 'self';
    const { getByRole } = render(place(ui));
    const secretBtn = getByRole('button', { name: 'Roll in secret (GM only)' });
    fireEvent.click(secretBtn);
    fireEvent.click(secretBtn);
    expect(rollVisibilitySignal.value).toBe('self');
    rollVisibilitySignal.value = 'public';
  });
});
