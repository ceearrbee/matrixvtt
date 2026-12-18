/** Party cards and the turn strip show the ruleset's own harm, not only hit points. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';

vi.mock('@dnd-kit/core', () => ({
  DndContext: (props) => h('div', null, props.children), useSensor: vi.fn(), useSensors: vi.fn(() => []), MouseSensor: {}, TouchSensor: {}, closestCenter: vi.fn(),
}));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: () => ({ attributes: {}, listeners: {}, setNodeRef: vi.fn(), transform: null, transition: undefined, isDragging: false }),
  SortableContext: (props) => h('div', null, props.children), horizontalListSortingStrategy: vi.fn(), verticalListSortingStrategy: vi.fn(),
}));
vi.mock('../ui/KnockRequests.jsx', () => ({ KnockRequests: () => null }));
vi.mock('../ui/InitiativeBar.jsx', () => ({ InitiativeBar: () => null }));

const { TurnCards } = await import('../ui/table/TurnCards.jsx');
const { CombatInitiativeStrip } = await import('../ui/CombatInitiativeStrip.jsx');
const { charactersSignal, initiativeSignal, tokensSignal, roomMembersSignal } = await import('../state/signals.js');

const ruleset = (name) => JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${name}.json`, 'utf8'));
afterEach(() => {
  cleanup();
  charactersSignal.value = new Map();
  tokensSignal.value = new Map();
  initiativeSignal.value = { active: false, order: [] };
});

function cards(name, sheet) {
  charactersSignal.value = new Map([['a', { id: 'a', name: 'Mara', ...sheet }]]);
  roomMembersSignal.value = [];
  const ui = /** @type {any} */ ({ state: { isGM: () => true, settings: { systemConfig: ruleset(name) } } });
  return render(h(TurnCards, { ui })).container;
}

function strip(name, token, { isGM = true, entry = {} } = {}) {
  const order = [{ token_id: 't1', name: 'Mara', ...entry }];
  const tokens = new Map([['t1', { id: 't1', name: 'Mara', color: '#888', ...token }]]);
  const ui = /** @type {any} */ ({
    state: { isGM: () => isGM, initiative: { active: true, round: 1, current_index: 0, order }, tokens, settings: { systemConfig: ruleset(name) } },
    _isMyCombatTurn: () => true,
  });
  initiativeSignal.value = ui.state.initiative;
  tokensSignal.value = tokens;
  return render(h(CombatInitiativeStrip, { ui })).container;
}

describe('party cards', () => {
  it('count Fate stress boxes across the named tracks', () => {
    const text = cards('fate', { stress: { Physical: [true, true, false], Mental: [false, false, false] } }).querySelector('.party-card__hp')?.textContent;
    expect(text).toBe('2 / 6');
  });

  it('show Savage Worlds wounds and Body Points', () => {
    expect(cards('savage-worlds', { wounds_count: 1, wounds_max: 3 }).querySelector('.party-card__hp')?.textContent).toBe('1 / 3');
    cleanup();
    expect(cards('opend6', { body_points_current: 14, body_points_max: 20 }).querySelector('.party-card__hp')?.textContent).toBe('14 / 20');
  });

  it('name the track in a title', () => {
    expect(cards('fate', { stress: { Physical: [true], Mental: [] } }).querySelector('.party-card__hp')?.getAttribute('title')).toBe('Stress');
  });

  it('show nothing for a sheet with no number to show', () => {
    expect(cards('dnd5e', {}).querySelector('.party-card__hp')).toBeNull();
  });
});

describe('turn strip', () => {
  it('shows Fate stress where the token has no hit points', () => {
    expect(strip('fate', { stress: [true, false, false] }).querySelector('.combat-init-strip__hp')?.textContent).toBe('Stress 1/3');
  });

  it('shows Savage Worlds wounds', () => {
    expect(strip('savage-worlds', { wounds_count: 2 }).querySelector('.combat-init-strip__hp')?.textContent).toBe('W2');
  });

  it('keeps the hit point fraction and bar for hit point systems', () => {
    const container = strip('dnd5e', { hp_current: 5, hp_max: 12 }, { entry: { hp_current: 5, hp_max: 12 } });
    expect(container.querySelector('.combat-init-strip__hp')?.textContent).toBe('5/12');
    expect(container.querySelector('.combat-init-strip__hp-bar')).not.toBeNull();
  });

  it('hides harm the viewer may not see', () => {
    const container = strip('fate', { stress: [true, false, false], show_hp: false }, { isGM: false });
    expect(container.querySelector('.combat-init-strip__hp')).toBeNull();
  });
});
