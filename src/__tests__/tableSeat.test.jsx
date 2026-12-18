/** Your place at the table edge: sheet, dice tray, turn marker, beads and the full sheet. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup, act, fireEvent } from '@testing-library/preact';

vi.mock('../ui/RightCompanion.jsx', () => ({
  RightCompanion: (p) => h('aside', { 'data-stub': 'companion', 'data-bare': String(!!p.bare) }, h('button', null, 'Inside')),
}));

const { Seat } = await import('../ui/table/Seat.jsx');
const { FullSheet, useFullSheet } = await import('../ui/table/FullSheet.jsx');
const { initiativeSignal, charactersSignal, tokensSignal } = await import('../state/signals.js');
const { companionCollapsedSignal, rollVisibilitySignal } = await import('../state/ui-signals.js');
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
const mount = (opts) => {
  const ui = makeUi(opts);
  return { ui, ...render(h(Seat, { ui })) };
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

describe('sheet card', () => {
  it('shows the player their own sheet, with ability numbers as plain text', () => {
    const { container } = mount();
    const card = container.querySelector('.sheet-card');
    expect(card.textContent).toContain('Mara');
    expect(card.textContent).toContain('Ranger 3');
    const meter = card.querySelector('[role="meter"]');
    expect(meter.getAttribute('aria-valuenow')).toBe('9');
    expect(meter.querySelector('button, input')).toBeNull();
    expect(card.querySelector('.sheet-card__numbers').textContent).toContain('+3');
    expect(card.querySelector('.sheet-card__numbers button')).toBeNull();
  });

  it('lists the conditions, removes one on a press and opens the dialog for more', () => {
    const { ui, getByRole } = mount({ conditions: ['prone'] });
    fireEvent.click(getByRole('button', { name: /^Remove prone/i }));
    expect(ui.mapRenderer.removeCondition).toHaveBeenCalledWith('t-mara', 'prone');
    fireEvent.click(getByRole('button', { name: 'Add condition' }));
    expect(ui.mapRenderer.showConditionDialog).toHaveBeenCalledWith('t-mara');
  });

  it('moves focus to + Condition when a removed condition takes its button away', () => {
    const { getByRole } = mount({ conditions: ['prone'] });
    const tag = getByRole('button', { name: /^Remove prone/i });
    tag.focus();
    fireEvent.click(tag);
    expect(document.activeElement).toBe(getByRole('button', { name: 'Add condition' }));
  });

  it('opens the full sheet for the character on the card', () => {
    const { ui, getByRole } = mount();
    fireEvent.click(getByRole('button', { name: 'Full sheet' }));
    expect(ui.selectCharacterById).toHaveBeenCalledWith('c-1');
  });
});

describe('dice tray', () => {
  it('waits with the dice the ruleset checks with, and throws them through the shared path', () => {
    const { ui, container, getByRole } = mount({ system: 'fate' });
    expect(container.querySelectorAll('.felt .die')).toHaveLength(4);
    fireEvent.click(getByRole('button', { name: 'Roll 4dF' }));
    expect(ui.rollDice).toHaveBeenCalledWith('4dF');
  });

  it('picks a die, and adds one on a second press', () => {
    const { ui, getByRole } = mount();
    fireEvent.click(getByRole('button', { name: 'Pick d6' }));
    fireEvent.click(getByRole('button', { name: 'Pick d6' }));
    fireEvent.click(getByRole('button', { name: 'Roll 2d6' }));
    expect(ui.rollDice).toHaveBeenCalledWith('2d6');
  });

  it('leaves the dice on the faces they landed on, in the colour of the token', () => {
    const { container } = mount();
    roll({ expression: '2d20kh1+5', results: [4, 17], modifiers: 5, total: 22, label: 'Stealth check' });
    const dice = [...container.querySelectorAll('.felt .die')];
    expect(dice.map((d) => d.textContent)).toEqual(['4', '17']);
    expect(dice[0].dataset.dropped).toBe('true');
    expect(container.querySelector('.dice-tray').style.getPropertyValue('--die')).toBe('#336699');
    expect(container.querySelector('.felt__total').textContent).toBe('22');
    expect(container.querySelector('.dice-tray [aria-live]').textContent).toContain('Stealth check: 22');
  });

  it('reads out the number the tray shows, which is the check total when a system has one', () => {
    const { container } = mount();
    roll({ expression: '4dF', results: [1, 0, 1, 0], modifiers: 2, total: 4, label: 'Notice', check: { total: 5 } });
    expect(container.querySelector('.felt__total').textContent).toBe('5');
    expect(container.querySelector('.dice-tray [aria-live]').textContent).toBe('Notice: 5');
  });

  it('tumbles again for a second throw with the same faces', () => {
    const { container } = mount();
    roll({ expression: '1d20', results: [7], total: 7 });
    const first = container.querySelector('.felt .die');
    roll({ expression: '1d20', results: [7], total: 7 });
    expect(container.querySelector('.felt .die')).not.toBe(first);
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
    const { getByRole } = render(h(Seat, { ui }));
    fireEvent.click(getByRole('button', { name: 'End the turn of Mara' }));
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
    const switchTab = ui.switchTab;
    const { container, unmount } = render(h(Host, { ui }));
    expect(panel(container)).toBeNull();
    /** @type {HTMLElement} */ (container.querySelector('#opener')).focus();
    act(() => ui.switchTab(TABS.NPC));
    expect(switchTab).toHaveBeenCalledWith(TABS.NPC);
    expect(container.querySelector('[data-stub="companion"]').dataset.bare).toBe('true');
    expect(document.activeElement).toBe(panel(container));
    fireEvent.keyDown(panel(container), { key: 'Escape' });
    expect(panel(container)).toBeNull();
    expect(document.activeElement.id).toBe('opener');
    unmount();
    expect(ui.switchTab).toBe(switchTab);
    expect(companionCollapsedSignal.value).toBe(false);
  });
});

describe('focus after picking a character', () => {
  const pickMara = (ui) => act(() => {
    ui.state.characters = new Map([[MARA.id, MARA]]);
    charactersSignal.value = ui.state.characters;
  });

  it('moves to the new sheet when the pressed card took the focus away', () => {
    const { ui, container } = mount({ character: null });
    /** @type {HTMLElement} */ (container.querySelector('.pick-card')).focus();
    pickMara(ui);
    expect(document.activeElement.classList.contains('sheet-card__name')).toBe(true);
  });

  it('stays where the player is typing, as in the chat composer', () => {
    const { ui } = mount({ character: null });
    const composer = document.createElement('textarea');
    document.body.appendChild(composer);
    composer.focus();
    pickMara(ui);
    expect(document.activeElement).toBe(composer);
    composer.remove();
  });
});
