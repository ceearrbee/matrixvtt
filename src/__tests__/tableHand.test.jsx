/** Cards in your hand: piles, the second press on a sunk card, pins, and what each card plays. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup, fireEvent, waitFor, act } from '@testing-library/preact';
import { Hand } from '../ui/table/Hand.jsx';
import { initiativeSignal } from '../state/signals.js';
import { VTT_EVENTS } from '../utils/constants.js';

const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));
const MARA = {
  id: 'c-1', type: 'pc', name: 'Mara', attributes: { dex: 14, careful: 3 }, fate_points: 0, aspects: ['Light sleeper'],
  actions: [{ name: 'Axe', attack_bonus: 5, damage: '1d8+3' }], spell_ids: ['s-1'], spell_slots: { 1: { total: 2, used: 2 } },
};
const TOKEN = { id: 't-mara', name: 'Mara', sheet_id: 'c-1', owner_user_id: '@me:m', map_id: 'm-1' };

/** @param {{ system?: string, turnOf?: string | null, map?: { id: string } | null, phone?: boolean }} [opts] */
function mount({ system = 'dnd5e', turnOf = null, map = { id: 'm-1' }, phone = false } = {}) {
  initiativeSignal.value = turnOf
    ? { active: true, round: 1, current_index: turnOf === 't-mara' ? 1 : 0, order: [{ token_id: 't-rat' }, { token_id: 't-mara' }] }
    : { active: false, order: [] };
  const ui = /** @type {any} */ ({
    state: {
      isGM: () => false, map, tokens: new Map([['t-mara', TOKEN]]), items: new Map(), selectedToken: null,
      spells: new Map([['s-1', { id: 's-1', name: 'Shield', level: 1, casting_time: '1 reaction' }]]),
      settings: { systemConfig: ruleset(system) },
    },
    widgetManager: { userId: '@me:m' }, chat: { announceMessage: vi.fn(async () => true) }, _log: vi.fn(),
    _showAttackModal: vi.fn(), castSpell: vi.fn(), rollAttributeCheck: vi.fn(), rollSkillCheck: vi.fn(), patchEntity: vi.fn(),
    markCombatActionUsed: vi.fn(), _getRollFormula: () => '1d20+{bonus}', _expandFormula: (_t, { bonus }) => `1d20+${bonus}`, _fireFormulaRoll: vi.fn(),
  });
  const view = render(h(Hand, { ui, entity: MARA, phone }));
  const card = (name) => view.getByRole('button', { name: new RegExp(`^${name}`) });
  const open = (pile) => fireEvent.click(view.getByRole('button', { name: new RegExp(`^${pile} \\d`) }));
  const titles = () => [...view.container.querySelectorAll('.hand-paper__title')].map((t) => t.textContent);
  return { ui, ...view, card, open, titles };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  initiativeSignal.value = { active: false, order: [] };
});

describe('the cards', () => {
  const lines = (view, label) => [...view.getByRole('region', { name: label }).querySelectorAll('.hand-line')];

  it('lie open together, one for each kind of thing', () => {
    const view = mount();
    expect(view.titles()).toEqual(['Attacks', 'Spells', 'Moves', 'Checks']);
    expect(lines(view, 'Attacks')[0].textContent).toContain('1d8+3');
  });

  it('list each skill under its ability', () => {
    const checks = lines(mount(), 'Checks').map((li) => [li.dataset.level, li.querySelector('.hand-line__name').textContent]);
    const at = checks.findIndex(([, name]) => name === 'Dexterity');
    expect(checks.slice(at, at + 5)).toEqual([['head', 'Dexterity'], ['under', 'Acrobatics'], ['under', 'Sleight of Hand'], ['under', 'Stealth'], ['head', 'Constitution']]);
    expect(checks).toHaveLength(24);
  });

  it('keep one plain list where skills belong to no ability', () => {
    expect(lines(mount({ system: 'fate' }), 'Checks').every((li) => li.dataset.level === undefined)).toBe(true);
  });

  it('show one at a time on a phone', () => {
    const view = mount({ phone: true });
    view.open('Checks');
    expect(view.container.querySelectorAll('.hand-paper')).toHaveLength(1);
    expect(view.card('Stealth')).toBeTruthy();
    expect(view.queryByRole('button', { name: /^Axe/ })).toBeNull();
  });
});

describe('a ready card', () => {
  it('opens the attack dialog, which spends the action', () => {
    const { ui, card } = mount({ turnOf: 't-mara' });
    fireEvent.click(card('Axe'));
    expect(ui._showAttackModal).toHaveBeenCalledWith('t-mara', { ...MARA.actions[0], note: '', cost: 'action_used' });
    expect(ui.markCombatActionUsed).not.toHaveBeenCalled();
  });

  it('rolls an attack without a map', () => {
    const { ui, card } = mount({ map: null });
    fireEvent.click(card('Axe'));
    expect(ui._showAttackModal).not.toHaveBeenCalled();
    expect(ui._fireFormulaRoll).toHaveBeenCalledWith('1d20+5', 'Axe attack', { characterId: 'c-1', note: '', unjudged: true });
  });

  it('lets a roll without a map show its result band where the game has no defense number', () => {
    const { ui, card } = mount({ system: 'pbta', map: null });
    fireEvent.click(card('Axe'));
    expect(ui._fireFormulaRoll).toHaveBeenCalledWith('1d20+5', 'Axe attack', { characterId: 'c-1', note: '', unjudged: false });
  });

  it('tells the room about a move and spends its action, only in a fight', async () => {
    const fight = mount({ turnOf: 't-mara' });
    fireEvent.click(fight.card('Dodge'));
    expect(fight.ui.chat.announceMessage).toHaveBeenCalledWith('Mara uses Dodge.');
    expect(fight.ui._log).toHaveBeenCalledWith('combat', 'Mara uses Dodge.');
    await waitFor(() => expect(fight.ui.markCombatActionUsed).toHaveBeenCalledWith('t-mara', 'action_used', undefined));
    cleanup();
    const calm = mount();
    fireEvent.click(calm.card('Dodge'));
    await waitFor(() => expect(calm.ui.chat.announceMessage).toHaveBeenCalled());
    expect(calm.ui.markCombatActionUsed).not.toHaveBeenCalled();
  });

  it('rolls checks for the character on the sheet', () => {
    const { ui, card } = mount();
    fireEvent.click(card('Dexterity'));
    expect(ui.rollAttributeCheck).toHaveBeenCalledWith('Dexterity', 14, MARA, '');
    fireEvent.click(card('Stealth'));
    expect(ui.rollSkillCheck).toHaveBeenCalledWith('Stealth', 2, MARA, '');
  });
});

describe('a double tap', () => {
  it('plays a move once, and a second card meanwhile still plays', async () => {
    const { ui, card } = mount({ turnOf: 't-mara' });
    fireEvent.click(card('Dodge'));
    fireEvent.click(card('Dodge'));
    fireEvent.click(card('Dash'));
    await waitFor(() => expect(ui.markCombatActionUsed).toHaveBeenCalledTimes(2));
    expect(ui.chat.announceMessage.mock.calls.map(([line]) => line)).toEqual(['Mara uses Dodge.', 'Mara uses Dash.']);
    fireEvent.click(card('Dodge'));
    await waitFor(() => expect(ui.markCombatActionUsed).toHaveBeenCalledTimes(3));
  });
});

describe('a sunk card', () => {
  it('gives the reason first and plays on the second press', () => {
    const { ui, container, card } = mount({ turnOf: 't-rat' });
    expect(card('Axe').textContent).toContain('On your turn');
    fireEvent.click(card('Axe'));
    expect(ui._showAttackModal).not.toHaveBeenCalled();
    expect(container.querySelector('[aria-live]').textContent).toBe('On your turn. Press again to play anyway.');
    fireEvent.click(card('Axe'));
    expect(ui._showAttackModal).toHaveBeenCalledWith('t-mara', expect.objectContaining({ note: 'played anyway' }));
    expect(container.querySelector('[data-state="asked"]')).toBeNull();
  });

  it('drops the question when the turn arrives', () => {
    const { container, card } = mount({ turnOf: 't-rat' });
    fireEvent.click(card('Axe'));
    act(() => { initiativeSignal.value = { ...initiativeSignal.value, current_index: 1 }; });
    expect(container.querySelector('[data-state="asked"]')).toBeNull();
    expect(card('Axe').textContent).not.toContain('Press again');
  });

  it('casts without a slot and says so', async () => {
    const { ui, card } = mount();
    fireEvent.click(card('Shield'));
    fireEvent.click(card('Shield'));
    await waitFor(() => expect(ui.castSpell).toHaveBeenCalledWith('s-1', 'c-1', { anyway: true, note: 'played anyway' }));
  });

  it('shows an error when a card fails to play, and plays again on the next press', async () => {
    expectConsoleError(/ErrorNotification/);
    const seen = [];
    const onError = (e) => seen.push(e.detail.error);
    window.addEventListener(VTT_EVENTS.ERROR, onError);
    const { ui, card } = mount();
    ui.castSpell.mockRejectedValueOnce(new Error('rate limited'));
    fireEvent.click(card('Shield'));
    fireEvent.click(card('Shield'));
    await waitFor(() => expect(seen).toHaveLength(1));
    window.removeEventListener(VTT_EVENTS.ERROR, onError);
    expect(seen[0].message).toBe('Could not play Shield');
    fireEvent.click(card('Shield'));
    fireEvent.click(card('Shield'));
    await waitFor(() => expect(ui.castSpell).toHaveBeenCalledTimes(2));
  });

  it('gives the bonus of an aspect without taking a point below zero', () => {
    const { ui, card } = mount({ system: 'fate' });
    fireEvent.click(card('Light sleeper'));
    expect(ui.patchEntity).not.toHaveBeenCalled();
    fireEvent.click(card('Light sleeper'));
    expect(ui.patchEntity).toHaveBeenCalledExactlyOnceWith('c-1', { pending_modifiers: [{ value: 2, source: 'Light sleeper' }] });
    expect(ui.chat.announceMessage.mock.calls[0][0]).toMatch(/played anyway$/);
    expect(ui._log.mock.calls[0][1]).toMatch(/played anyway$/);
  });
});

describe('pinned cards', () => {
  const keep = (view) => fireEvent.click(view.getAllByRole('button', { name: 'Keep Dodge in your hand' })[0]);

  it('stand on the Hand card, which comes first next time', () => {
    keep(mount());
    cleanup();
    const next = mount();
    expect(next.titles()).toEqual(['Hand', 'Attacks', 'Spells', 'Moves', 'Checks']);
    keep(next);
    expect(next.titles()[0]).toBe('Attacks');
    expect(Object.keys(localStorage)).toContain('vtt:hand:c-1::@me:m');
  });

  it('open first on a phone', () => {
    const first = mount({ phone: true });
    first.open('Moves');
    keep(first);
    cleanup();
    expect(mount({ phone: true }).getByRole('button', { name: /^Hand 1/ }).getAttribute('aria-pressed')).toBe('true');
  });

  it('survive a stored value that is not a list', () => {
    localStorage.setItem('vtt:hand:c-1::@me:m', '{');
    expect(() => mount()).not.toThrow();
  });
});
