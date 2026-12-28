/** Name cards: what each viewer may read on one, and what the card with the turn offers. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { cardFields, turnActions } from '../ui/table/name-card.js';
import { NameCard } from '../ui/table/NameCard.jsx';
import { CombatInitiativeStrip } from '../ui/CombatInitiativeStrip.jsx';
import { charactersSignal, initiativeSignal, tokensSignal } from '../state/signals.js';
import { STORAGE_KEYS } from '../utils/constants.js';

vi.mock('@dnd-kit/core', () => ({
  DndContext: (props) => h('div', null, props.children), useSensor: vi.fn(), useSensors: vi.fn(() => []), MouseSensor: {}, TouchSensor: {}, closestCenter: vi.fn(),
}));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: () => ({ attributes: {}, listeners: {}, setNodeRef: vi.fn(), transform: null, transition: undefined, isDragging: false }),
  SortableContext: (props) => h('div', null, props.children), horizontalListSortingStrategy: vi.fn(), verticalListSortingStrategy: vi.fn(),
}));

const RULESETS = readdirSync(`${process.cwd()}/src/content/rulesets`).filter((f) => f.endsWith('.json'))
  .map((f) => [f.replace('.json', ''), JSON.parse(readFileSync(`${process.cwd()}/src/content/rulesets/${f}`, 'utf8'))])
  .filter(([, r]) => /** @type {any} */ (r).character_sheet);
const ruleset = (name) => Object.fromEntries(RULESETS)[name];

const ORC = { id: 'n-1', type: 'npc', name: 'Orc', creature_type: 'Humanoid', ac: 13, speed: 30, actions: [{ name: 'Greataxe', attack_bonus: 5, damage: '1d12+3' }] };
const MARA = {
  id: 'c-1', type: 'pc', name: 'Mara', class_level: 'Rogue 5', ac: 15, speed: 30, player_user_id: '@me:m', attributes: { dex: 14 },
  actions: ['Shortsword', 'Crossbow', 'Dagger'].map((name) => ({ name, attack_bonus: 7, damage: '1d6' })),
};
const TOKENS = {
  't-orc': { id: 't-orc', type: 'npc', name: 'Orc 1', sheet_id: 'n-1', map_id: 'm-1', disposition: 'hostile', conditions: ['prone'] },
  't-orc2': { id: 't-orc2', type: 'npc', name: 'Orc 2', sheet_id: 'n-1', map_id: 'm-1', disposition: 'hostile' },
  't-mara': { id: 't-mara', type: 'pc', name: 'Mara', sheet_id: 'c-1', map_id: 'm-1', owner_user_id: '@me:m' },
};

function world({ isGM = true, system = 'dnd5e', me = '@me:m', current = 0, tokens = TOKENS, order = undefined } = {}) {
  const list = order ?? [
    { token_id: 't-orc', name: 'Orc 1', initiative: 18, hp_current: 5, hp_max: 15 },
    { token_id: 't-mara', name: 'Mara', initiative: 12, hp_current: 20, hp_max: 28 },
    { token_id: 't-orc2', name: 'Orc 2', initiative: 9, hp_current: 15, hp_max: 15 },
  ];
  const state = {
    isGM: () => isGM, widgetManager: { userId: me }, map: { id: 'm-1' }, selectedToken: null, getCurrentCharacter: () => null,
    tokens: new Map(Object.entries(tokens)), items: new Map(), spells: new Map(),
    characters: new Map([['c-1', MARA]]), npcs: new Map([['n-1', ORC]]),
    canEditEntity: (e) => isGM || e?.player_user_id === me,
    settings: { systemConfig: ruleset(system) },
    initiative: { active: true, round: 2, current_index: current, order: list },
  };
  tokensSignal.value = state.tokens;
  initiativeSignal.value = state.initiative;
  return /** @type {any} */ ({
    state, widgetManager: { userId: me }, selectNPCById: vi.fn(), selectCharacterById: vi.fn(), _showAttackModal: vi.fn(),
    reorderInitiative: vi.fn(), _deriveCharacterSaves: () => ({}), _log: vi.fn(), chat: { announceMessage: vi.fn(async () => true) },
  });
}
const fields = (ui, i) => cardFields(ui, { entry: ui.state.initiative.order[i], token: ui.state.tokens.get(ui.state.initiative.order[i].token_id) });
const strip = (ui) => render(h(CombatInitiativeStrip, { ui, Card: NameCard }));

afterEach(() => {
  cleanup();
  localStorage.clear();
  charactersSignal.value = new Map(); tokensSignal.value = new Map();
  initiativeSignal.value = { active: false, order: [] };
});

describe('what a card tells', () => {
  it('gives the GM harm, defence, conditions and side', () => {
    expect(fields(world(), 0)).toMatchObject({
      name: 'Orc 1', foe: true, conditions: ['Prone'], defence: { label: 'AC', value: 13 }, harm: { label: 'HP', text: '5/15', ratio: 5 / 15 }, line: 'Humanoid',
    });
  });

  it('keeps hit points, defence and stats of a foe from a player', () => {
    const seen = fields(world({ isGM: false }), 0);
    expect(seen).toMatchObject({ name: 'Orc 1', harm: null, defence: null, stats: [], canAct: false, canOpen: false });
  });

  it('shows them to a player once the GM shares the hit points', () => {
    const ui = world({ isGM: false, tokens: { ...TOKENS, 't-orc': { ...TOKENS['t-orc'], show_hp: true } } });
    expect(fields(ui, 0)).toMatchObject({ harm: { text: '5/15' }, defence: { value: 13 } });
  });

  it('gives the place of a token on the open map, and of none a player cannot see', () => {
    const tokens = { ...TOKENS, 't-orc': { ...TOKENS['t-orc'], col: 7, row: 4 } };
    expect(fields(world({ tokens }), 0).place).toBe('column 8, row 5');
    const player = world({ isGM: false, tokens });
    player.state.isTokenVisibleToPlayer = () => false;
    expect(fields(player, 0).place).toBe('');
  });

  it('does not write the defence twice among the stats', () => {
    expect(fields(world(), 1).stats.map((s) => s.label)).not.toContain('AC');
  });

  it.each(RULESETS)('reads %s without a D&D word of its own', (_name, rules) => {
    const ui = world({ system: _name });
    const seen = fields(ui, 1);
    expect(seen.name).toBe('Mara');
    const key = /** @type {any} */ (rules).combat?.defenseKey;
    if (key === null) expect(seen.defence).toBeNull();
    else expect(seen.defence).toEqual(key && key !== 'ac' ? null : { label: 'AC', value: 15 });
  });
});

describe('actions of the turn', () => {
  it('are the first two attacks', () => {
    expect(turnActions(world().state, MARA, []).map((c) => c.name)).toEqual(['Shortsword', 'Crossbow']);
  });

  it('are the pinned cards when there are any', () => {
    expect(turnActions(world().state, MARA, ['character_actions:Dagger']).map((c) => c.name)).toEqual(['Dagger']);
  });

  it('follow the pins this player stored', () => {
    localStorage.setItem(`${STORAGE_KEYS.HAND}:c-1::@me:m`, JSON.stringify(['character_actions:Dagger']));
    const view = strip(world({ isGM: false, current: 1 }));
    expect([...view.container.querySelectorAll('.name-card__action b')].map((b) => b.textContent)).toEqual(['Dagger']);
  });

  it('play from the token that has the turn, not from its twin', () => {
    const ui = world({ current: 2 });
    fireEvent.click(strip(ui).getByRole('button', { name: /^Greataxe/ }));
    expect(ui._showAttackModal).toHaveBeenCalledWith('t-orc2', expect.objectContaining({ name: 'Greataxe' }));
  });

  it('stay off a character run by its player, for the GM', () => {
    expect(strip(world({ current: 1, me: '@gm:m' })).container.querySelector('.name-card__action')).toBeNull();
  });

  it('are only on the card with the turn', () => {
    const { container } = strip(world({ current: 0 }));
    expect(container.querySelectorAll('.name-card__actions')).toHaveLength(1);
    expect(container.querySelector('[aria-current="true"] .name-card__actions')).not.toBeNull();
  });
});

describe('a character who is not on the map', () => {
  const party = (opts) => {
    const ui = world(opts);
    ui.state.activeMapId = 'm-1';
    ui.placeSheetOnMap = vi.fn(async () => {});
    return { ui, view: render(h(NameCard, { ui, entity: MARA })) };
  };

  it('has a button for the GM that puts it there', () => {
    const { ui, view } = party();
    fireEvent.click(view.getByRole('button', { name: 'Put on the map' }));
    expect(ui.placeSheetOnMap).toHaveBeenCalledWith('c-1', 'pc');
  });

  it('tells its player who does that', () => {
    const { view } = party({ isGM: false });
    expect(view.container.textContent).toContain('Your GM puts you on the map');
    expect(view.queryByRole('button', { name: 'Put on the map' })).toBeNull();
  });

  it('says nothing to the other players', () => {
    expect(party({ isGM: false, me: '@other:m' }).view.container.textContent).not.toContain('on the map');
  });

  it('is an ordinary card once it has a token, or while no map is open', () => {
    const ui = world();
    ui.state.activeMapId = 'm-1';
    expect(render(h(NameCard, { ui, entity: MARA, token: TOKENS['t-mara'] })).queryByRole('button', { name: 'Put on the map' })).toBeNull();
    cleanup();
    ui.state.activeMapId = null;
    expect(render(h(NameCard, { ui, entity: MARA })).queryByRole('button', { name: 'Put on the map' })).toBeNull();
  });
});

describe('the row', () => {
  it('opens a creature for the GM by press and by Enter, and a character for a player', () => {
    const ui = world();
    const { getByRole, container } = strip(ui);
    fireEvent.click(getByRole('button', { name: 'Open the sheet of Orc 2' }));
    fireEvent.keyDown(container.querySelectorAll('.combat-init-strip__row')[2], { key: 'Enter' });
    expect(ui.selectNPCById.mock.calls).toEqual([['n-1'], ['n-1']]);
    cleanup();
    const player = world({ isGM: false });
    const view = strip(player);
    expect(view.queryByRole('button', { name: 'Open the sheet of Orc 1' })).toBeNull();
    fireEvent.click(view.getByRole('button', { name: 'Open the sheet of Mara' }));
    expect(player.selectCharacterById).toHaveBeenCalledWith('c-1');
  });

  it('reorders with the arrow keys on a card, and leaves the arrows alone on its buttons', () => {
    const ui = world();
    const { container, getByRole } = strip(ui);
    fireEvent.keyDown(getByRole('button', { name: /^Greataxe/ }), { key: 'ArrowRight' });
    expect(ui.reorderInitiative).not.toHaveBeenCalled();
    fireEvent.keyDown(container.querySelector('.combat-init-strip__row'), { key: 'ArrowRight' });
    expect(ui.reorderInitiative).toHaveBeenCalledWith(0, 1);
  });

  it('holds ten combatants, one of them with the turn', () => {
    const order = Array.from({ length: 10 }, (_, i) => ({ token_id: `x-${i}`, name: `Orc ${i}`, initiative: 20 - i }));
    const { container } = strip(world({ order, tokens: Object.fromEntries(order.map((e) => [e.token_id, { id: e.token_id, name: e.name }])) }));
    expect(container.querySelectorAll('.combat-init-strip__row')).toHaveLength(10);
    expect(container.querySelectorAll('[aria-current="true"]')).toHaveLength(1);
  });

  it('says Foe in words, since the red edge is only a colour', () => {
    const rows = strip(world()).container.querySelectorAll('.combat-init-strip__row');
    expect(rows[0].textContent).toContain('Foe');
    expect(rows[1].textContent).not.toContain('Foe');
  });
});
