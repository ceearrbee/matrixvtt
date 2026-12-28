/** Play at the Table: the token bar, the typed mod, the attack target, conditions on the sheet, undo of damage, and what a deletion says. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { TokenActionBar } from '../ui/TokenActionBar.jsx';
import { TurnMarker } from '../ui/table/TurnMarker.jsx';
import { NameCard } from '../ui/table/NameCard.jsx';
import { Conditions } from '../ui/character-sheet-sections/display.js';
import { openAttackResolveModal } from '../ui/AttackModal.jsx';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { deleteMap } from '../ui/maps/deleteMap.js';
import { toggleFog } from '../ui/gm/fog-ops.js';
import { rollAttributeCheck, rollSkillCheck } from '../ui/dice-helpers.js';
import { resolveAttack } from '../ui/attack-modal.js';
import { undoDrawing } from '../state/writers/world-writers.js';
import { YjsManager } from '../state/YjsManager.js';
import { DiceRoller } from '../dice-roller.js';
import { activeMapIdSignal, initiativeSignal, tokensSignal } from '../state/signals.js';
import {
  activeTabSignal, companionCollapsedSignal, fullSheetOpenSignal, lookSignal, selectedCharacterIdSignal, selectedTokenSignal,
} from '../state/ui-signals.js';
import { TABS, VTT_EVENTS } from '../utils/constants.js';
import { LOOKS } from '../utils/ui-constants.js';

const HERO = { id: 't-hero', name: 'Mara', sheet_id: 'c-1', map_id: 'm-1', ac: 14, disposition: 'friendly', owner_user_id: '@me:m' };
const ALLY = { id: 't-ally', name: 'Bram', map_id: 'm-1', ac: 10, disposition: 'friendly' };
const ORC = { id: 't-orc', name: 'Orc', map_id: 'm-1', ac: 10, disposition: 'hostile' };

function typeMod(value) {
  const input = document.createElement('input');
  input.id = 'dice-modifier';
  input.value = String(value);
  document.body.append(input);
}

function makeUi({ isGM = true, systemConfig = {} } = {}) {
  const tokens = new Map([ALLY, HERO, ORC].map((t) => [t.id, t]));
  tokensSignal.value = tokens;
  activeMapIdSignal.value = 'm-1';
  return /** @type {any} */ ({
    state: { isGM: () => isGM, roomMapId: 'm-1', tokens, characters: new Map(), npcs: new Map(), settings: { systemConfig }, widgetManager: { userId: '@me:m' } },
    widgetManager: { userId: '@me:m' }, diceRoller: new DiceRoller(), _calcModifier: () => 1,
    chat: { _send: vi.fn(async () => true) }, _toast: vi.fn(), _log: vi.fn(),
    nextTurn: vi.fn(), prevTurn: vi.fn(), endCombat: vi.fn(), _isMyCombatTurn: () => false,
  });
}

const text = () => document.body.textContent;

beforeEach(() => { document.body.innerHTML = ''; });
afterEach(() => {
  closeAllOpenModals();
  cleanup();
  lookSignal.value = LOOKS.TABLE;
  fullSheetOpenSignal.value = false; companionCollapsedSignal.value = false;
  selectedTokenSignal.value = null; selectedCharacterIdSignal.value = null;
  tokensSignal.value = new Map(); activeMapIdSignal.value = null;
  initiativeSignal.value = { active: false, order: [] };
});

describe('the token bar at the Table', () => {
  it('leaves only while the sheet of that token is open', () => {
    const ui = makeUi();
    selectedTokenSignal.value = HERO.id;
    activeTabSignal.value = TABS.SHEET;
    selectedCharacterIdSignal.value = 'c-1';
    fullSheetOpenSignal.value = true;
    expect(render(h(TokenActionBar, { ui })).container.querySelector('#token-action-bar')).toBeNull();
    cleanup();
    fullSheetOpenSignal.value = false;
    expect(render(h(TokenActionBar, { ui })).container.querySelector('#token-action-bar')).not.toBeNull();
  });
});

describe('the typed mod', () => {
  let seen;
  const onRoll = (e) => seen.push(e.detail);
  beforeEach(() => { seen = []; window.addEventListener(VTT_EVENTS.DICE_ROLL_RESULT, onRoll); });
  afterEach(() => window.removeEventListener(VTT_EVENTS.DICE_ROLL_RESULT, onRoll));

  it('is added once to checks and skills, and the result names it', () => {
    typeMod(2);
    rollAttributeCheck(makeUi(), 'Dex', 12, null);
    rollSkillCheck(makeUi(), 'Stealth', 3, null);
    expect(seen.map((d) => [d.modifiers, d.label])).toEqual([[3, 'Dex check (mod +2)'], [5, 'Stealth check (mod +2)']]);
  });

  it('is not named where the roll has no place for a bonus', () => {
    typeMod(2);
    rollAttributeCheck(makeUi({ systemConfig: { rolls: { attribute: '3d6' } } }), 'ST', 12, null);
    expect(seen[0].label).toBe('ST check');
  });

  it('is added to an attack, and the message names it', async () => {
    typeMod(-1);
    const ui = makeUi();
    const roll = vi.spyOn(ui.diceRoller, 'roll');
    await resolveAttack(ui, HERO.id, ORC.id, { name: 'Axe', attack_bonus: 5 }, null);
    expect(roll).toHaveBeenCalledWith('1d20+4');
    expect(ui.chat._send.mock.calls[0][0]).toContain(', mod -1.');
  });
});

describe('the attack target', () => {
  const select = () => /** @type {HTMLSelectElement} */ (document.querySelector('#attack-target'));
  const rollButton = () => /** @type {HTMLButtonElement} */ (document.querySelector('[aria-label="Roll the attack dice"]'));

  it('is asked for, and Roll waits for it', async () => {
    await openAttackResolveModal(makeUi(), HERO.id, { name: 'Axe' });
    expect(select().value).toBe('');
    expect(select().options[0].textContent).toBe('Choose a target');
    expect(rollButton().disabled).toBe(true);
    fireEvent.change(select(), { target: { value: ORC.id } });
    await vi.waitFor(() => expect(rollButton().disabled).toBe(false));
  });

  it('is the selected foe, and never a selected friend', async () => {
    selectedTokenSignal.value = ORC.id;
    await openAttackResolveModal(makeUi(), HERO.id, { name: 'Axe' });
    expect(select().value).toBe(ORC.id);
    closeAllOpenModals();
    selectedTokenSignal.value = ALLY.id;
    await openAttackResolveModal(makeUi(), HERO.id, { name: 'Axe' });
    expect(select().value).toBe('');
  });
});

describe('conditions', () => {
  const systemConfig = { conditions: [{ key: 'prone', label: 'Prone' }, { key: 'stunned', label: 'Stunned' }] };
  const sheet = { id: 'c-1', name: 'Mara', conditions: ['stunned'] };

  it('on the sheet are those of its token', () => {
    const ui = makeUi({ systemConfig });
    ui.state.tokens.set(HERO.id, { ...HERO, conditions: ['prone'] });
    expect(render(h(Conditions, { ui, character: sheet })).container.textContent).toBe('ConditionsProne');
  });

  it('on the sheet stay its own without a token', () => {
    const ui = makeUi({ systemConfig });
    ui.state.tokens.delete(HERO.id);
    expect(render(h(Conditions, { ui, character: sheet })).container.textContent).toBe('ConditionsStunned');
  });

  it('on a small card are one and a count, and all are read out', () => {
    const ui = makeUi({ systemConfig });
    const token = { ...ORC, conditions: ['prone', 'stunned'] };
    const card = render(h(NameCard, { ui, token, entry: { token_id: ORC.id, name: 'Orc' } })).container.querySelector('.name-card__conditions');
    expect(card.querySelector('[aria-hidden]').textContent).toBe('Prone+1');
    expect(card.querySelector('.sr-only').textContent).toBe('Prone, Stunned');
  });
});

describe('undo after damage', () => {
  it('gives the sheet the hit points of its token again', async () => {
    const yjs = new YjsManager('!room:test');
    const sheet = { id: 'c-1', hp_current: 10, hp_max: 10 };
    yjs.charactersMap.set('c-1', sheet);
    yjs.tokensMap.set('t', { sheet_id: 'c-1', hp_current: 10, hp_max: 10 });
    yjs.undoManager.stopCapturing();
    yjs.tokensMap.set('t', { sheet_id: 'c-1', hp_current: 4, hp_max: 10 });
    yjs.charactersMap.set('c-1', { ...sheet, hp_current: 4 });
    const sm = { yjs, tokens: yjs.tokensMap, characters: yjs.charactersMap, updateCharacter: async (id, next) => { yjs.charactersMap.set(id, next); } };
    expect(undoDrawing(sm)).toBe(true);
    await vi.waitFor(() => expect(yjs.charactersMap.get('c-1').hp_current).toBe(10));
    yjs.destroy();
  });
});

describe('what the GM is asked', () => {
  it('before fog is turned off, but not before it is turned on', async () => {
    const ui = { state: { isGM: () => true, fog: { mode: 'hidden', revealed: [] }, cancelDebouncedSend: vi.fn(), updateFog: vi.fn(async () => {}) }, _toast: vi.fn() };
    toggleFog(ui);
    expect(text()).toContain('Reveal the entire map to every player?');
    expect(ui.state.updateFog).not.toHaveBeenCalled();
    fireEvent.click(document.querySelector('[data-confirm]'));
    await vi.waitFor(() => expect(ui.state.updateFog).toHaveBeenCalledWith({ mode: 'visible', revealed: [] }));
    ui.state.fog = { mode: 'visible', revealed: [] };
    await toggleFog(ui);
    expect(ui.state.updateFog).toHaveBeenLastCalledWith({ mode: 'hidden', revealed: [] });
  });

  it('before a map is deleted, with what goes with it', () => {
    const on = (id, n, map_id = 'm-1') => Array.from({ length: n }, (_, i) => [`${id}${i}`, { map_id }]);
    const none = new Map();
    deleteMap({ state: {
      maps: new Map([['m-1', { name: 'Cave', width_cells: 4, height_cells: 4 }]]), tokens: new Map([...on('t', 2), ...on('x', 3, 'm-2')]),
      walls: new Map(on('w', 1)), lights: none, pins: none, paths: none, templates: none, drawings: [{ map_id: 'm-1' }],
    } }, 'm-1', vi.fn());
    expect(text()).toContain('This also deletes 2 tokens, 1 wall, 1 drawing and its fog. Character sheets stay.');
  });
});

describe('the turn controls', () => {
  const show = (isGM) => {
    const ui = makeUi({ isGM });
    initiativeSignal.value = { active: true, round: 1, current_index: 0, order: [{ token_id: ORC.id, name: 'Orc' }] };
    return { ui, view: render(h(TurnMarker, { ui, entity: null, pools: [] })) };
  };

  it('have Previous turn and End combat in a menu beside Next turn', () => {
    const { ui, view } = show(true);
    const press = (name) => {
      fireEvent.click(view.getByRole('button', { name: 'Fight controls' }));
      fireEvent.click(view.getByRole('menuitem', { name }));
    };
    press(/^Previous turn/);
    press('End combat');
    expect([ui.prevTurn, ui.endCombat].map((f) => f.mock.calls.length)).toEqual([1, 1]);
  });

  it('give a player no menu', () => {
    expect(show(false).view.queryByRole('button', { name: 'Fight controls' })).toBeNull();
  });
});
