/**
 * A player may end their own turn and change their own roll and action
 * pips; every other initiative write is the GM's. A refused write must
 * leave the local order exactly as it was.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { canWriteInitiative } from '../state/reader.js';
import { updateInitiative } from '../state/writers/combat-writers.js';
import { nextTurn } from '../ui/combat/turn-flow.js';
import { toggleCombatAction, markCombatActionUsed } from '../ui/combat/action-economy.js';
import { VTTError, ErrorType } from '../utils/errorHandling.js';
import { addTokenToInitiative, setInitiativeRoll, removeFromInitiative } from '../ui/combat/initiative.js';
import { rollMyInitiative } from '../ui/combat/start-combat.js';
import { VTT_EVENTS } from '../utils/constants.js';

const ME = '@me:x';

function makeSm({ gm = false } = {}) {
  return {
    powerLevels: { users: { '@gm:x': 100, ...(gm ? { [ME]: 100 } : {}) }, users_default: 0 },
    widgetManager: { userId: ME },
    settings: { systemConfig: {} },
    tokens: new Map([
      ['tm', { id: 'tm', name: 'Mine', owner_user_id: ME }],
      ['to', { id: 'to', name: 'Orc', owner_user_id: null }],
    ]),
  };
}

function makeInit(currentIndex = 0) {
  return {
    active: true,
    round: 1,
    current_index: currentIndex,
    order: [
      { id: 'e-mine', token_id: 'tm', name: 'Mine', initiative: 15, action_used: true },
      { id: 'e-orc', token_id: 'to', name: 'Orc', initiative: 10, action_used: true },
    ],
  };
}

function withEntry(init, id, patch) {
  return { ...init, order: init.order.map((e) => (e.id === id ? { ...e, ...patch } : e)) };
}

describe('canWriteInitiative', () => {
  it('lets the GM write anything', () => {
    const prev = makeInit(1);
    expect(canWriteInitiative(makeSm({ gm: true }), prev, { ...prev, order: [] })).toBe(true);
  });

  it('lets a player end their own turn and reset the next combatant', () => {
    const prev = makeInit(0);
    const next = { ...withEntry(prev, 'e-orc', { action_used: false }), current_index: 1 };
    expect(canWriteInitiative(makeSm(), prev, next)).toBe(true);
  });

  it('refuses to advance someone else\'s turn', () => {
    const prev = makeInit(1);
    expect(canWriteInitiative(makeSm(), prev, { ...prev, current_index: 0, round: 2 })).toBe(false);
  });

  it('refuses a round change off the player\'s turn', () => {
    const prev = makeInit(1);
    expect(canWriteInitiative(makeSm(), prev, { ...prev, round: 5 })).toBe(false);
  });

  it('lets a player change their own roll and re-sort', () => {
    const prev = makeInit(1);
    const rolled = withEntry(prev, 'e-mine', { initiative: 3 });
    const next = { ...rolled, order: [rolled.order[1], rolled.order[0]], current_index: 0 };
    expect(canWriteInitiative(makeSm(), prev, next)).toBe(true);
  });

  it('refuses a change to another combatant\'s roll or pips', () => {
    const prev = makeInit(0);
    expect(canWriteInitiative(makeSm(), prev, withEntry(prev, 'e-orc', { initiative: 1 }))).toBe(false);
    expect(canWriteInitiative(makeSm(), prev, withEntry(prev, 'e-orc', { action_used: false }))).toBe(false);
  });

  it('lets a player toggle their own pips off turn', () => {
    const prev = makeInit(1);
    expect(canWriteInitiative(makeSm(), prev, withEntry(prev, 'e-mine', { action_used: false }))).toBe(true);
  });

  it('lets a player count down their own open attacks, and nobody else\'s', () => {
    const prev = makeInit(1);
    expect(canWriteInitiative(makeSm(), prev, withEntry(prev, 'e-mine', { action_used_left: 1 }))).toBe(true);
    expect(canWriteInitiative(makeSm(), prev, withEntry(prev, 'e-orc', { action_used_left: 1 }))).toBe(false);
  });

  it('refuses a re-sort that no roll change explains', () => {
    const prev = makeInit(1);
    const next = { ...prev, order: [prev.order[1], prev.order[0]], current_index: 0 };
    expect(canWriteInitiative(makeSm(), prev, next)).toBe(false);
  });

  it('refuses adding, removing or renaming entries and ending combat', () => {
    const prev = makeInit(0);
    const extra = { id: 'e-new', token_id: 'tm', name: 'Again', initiative: 20 };
    expect(canWriteInitiative(makeSm(), prev, { ...prev, order: [...prev.order, extra] })).toBe(false);
    expect(canWriteInitiative(makeSm(), prev, { ...prev, order: [prev.order[0]] })).toBe(false);
    expect(canWriteInitiative(makeSm(), prev, withEntry(prev, 'e-mine', { name: 'Hero' }))).toBe(false);
    expect(canWriteInitiative(makeSm(), prev, { ...prev, active: false })).toBe(false);
  });
});

describe('updateInitiative writer', () => {
  it('rejects a player write the rule refuses and leaves the doc alone', async () => {
    const set = vi.fn();
    const sm = { ...makeSm(), initiative: makeInit(1), yjs: { initiativeMap: { set } } };
    await expect(updateInitiative(sm, { ...sm.initiative, current_index: 0 })).rejects.toThrow();
    expect(set).not.toHaveBeenCalled();
  });

  it('accepts a player ending their own turn', async () => {
    const set = vi.fn();
    const sm = { ...makeSm(), initiative: makeInit(0), yjs: { initiativeMap: { set } } };
    await updateInitiative(sm, { ...sm.initiative, current_index: 1 });
    expect(set).toHaveBeenCalledTimes(1);
  });
});

function makeUi({ currentIndex = 0, reject = true } = {}) {
  const sm = makeSm();
  const initiative = makeInit(currentIndex);
  const snapshot = structuredClone(initiative);
  const ui = {
    _toast: vi.fn(),
    _isMyCombatTurn: () => currentIndex === 0,
    _getRollFormula: () => '1d20+{bonus}',
    _expandFormula: () => '1d20',
    diceRoller: { roll: () => ({ result: 7 }) },
    state: {
      ...sm,
      characters: new Map(),
      npcs: new Map(),
      initiative,
      isGM: () => false,
      updateInitiative: reject
        ? vi.fn().mockRejectedValue(new Error('refused'))
        : vi.fn().mockResolvedValue(undefined),
    },
  };
  return { ui, snapshot };
}

describe('callers leave local state alone when the write is refused', () => {
  afterEach(() => vi.restoreAllMocks());

  it('nextTurn', async () => {
    expectConsoleError('[ErrorNotification] [state_write] Failed to save initiative');
    expectConsoleError('[ErrorNotification] Original error: Error: refused');
    const { ui, snapshot } = makeUi();
    await nextTurn(ui);
    expect(ui.state.updateInitiative).toHaveBeenCalled();
    expect(ui.state.initiative).toEqual(snapshot);
  });

  it('toggleCombatAction', async () => {
    expectConsoleError('[ErrorNotification] [state_write] Failed to save initiative');
    expectConsoleError('[ErrorNotification] Original error: Error: refused');
    const { ui, snapshot } = makeUi();
    await toggleCombatAction(ui, 'action_used');
    expect(ui.state.updateInitiative.mock.calls[0][0].order[0].action_used).toBe(false);
    expect(ui.state.initiative).toEqual(snapshot);
  });

  it('markCombatActionUsed', async () => {
    expectConsoleError('[ErrorNotification] [state_write] Failed to save initiative');
    expectConsoleError('[ErrorNotification] Original error: Error: refused');
    const { ui, snapshot } = makeUi();
    ui.state.initiative.order[0].action_used = false;
    snapshot.order[0].action_used = false;
    await markCombatActionUsed(ui, 'tm', 'action_used');
    expect(ui.state.updateInitiative.mock.calls[0][0].order[0].action_used).toBe(true);
    expect(ui.state.initiative).toEqual(snapshot);
  });

  it('shows the permission reason when the rule refuses', async () => {
    const { ui } = makeUi();
    ui.state.updateInitiative = vi.fn().mockRejectedValue(new VTTError(ErrorType.PERMISSION, 'Not yours.'));
    await toggleCombatAction(ui, 'action_used');
    expect(ui._toast).toHaveBeenCalledWith('Not yours.', 'error');
  });

  it('rollMyInitiative', async () => {
    expectConsoleError('[ErrorNotification] [state_write] Failed to save initiative');
    expectConsoleError('[ErrorNotification] Original error: Error: refused');
    const { ui, snapshot } = makeUi();
    await rollMyInitiative(ui, 'tm');
    expect(ui.state.updateInitiative.mock.calls[0][0].order.find((e) => e.id === 'e-mine').initiative).toBe(7);
    expect(ui.state.initiative).toEqual(snapshot);
  });

  it('rollMyInitiative toasts a template that will not roll', async () => {
    const { ui, snapshot } = makeUi();
    ui.diceRoller.roll = () => { throw new Error('Invalid dice formula'); };
    await rollMyInitiative(ui, 'tm');
    expect(ui._toast).toHaveBeenCalledWith(expect.stringContaining('Mine'), 'error');
    expect(ui.state.updateInitiative).not.toHaveBeenCalled();
    expect(ui.state.initiative).toEqual(snapshot);
  });

  it('setInitiativeRoll as GM', async () => {
    expectConsoleError('[ErrorNotification] [state_write] Failed to save initiative');
    expectConsoleError('[ErrorNotification] Original error: Error: refused');
    const { ui, snapshot } = makeUi();
    ui.state.isGM = () => true;
    await setInitiativeRoll(ui, 1, '30');
    expect(ui.state.updateInitiative.mock.calls[0][0].order[0].id).toBe('e-orc');
    expect(ui.state.initiative).toEqual(snapshot);
  });

  it('addTokenToInitiative toasts the failure instead of throwing', async () => {
    expectConsoleError('[ErrorNotification] [state_write] Failed to save initiative');
    expectConsoleError('[ErrorNotification] Original error: Error: refused');
    const { ui, snapshot } = makeUi();
    ui.state.isGM = () => true;
    ui.state.tokens.set('tn', { id: 'tn', name: 'Newcomer' });
    const errors = vi.fn();
    window.addEventListener(VTT_EVENTS.ERROR, errors);
    await expect(addTokenToInitiative(ui, 'tn')).resolves.toBeUndefined();
    window.removeEventListener(VTT_EVENTS.ERROR, errors);
    expect(errors).toHaveBeenCalled();
    expect(ui.state.initiative).toEqual(snapshot);
  });

  it('addTokenToInitiative toasts a failed combat start instead of throwing', async () => {
    expectConsoleError('[ErrorNotification] [state_write] Failed to start combat');
    expectConsoleError('[ErrorNotification] Original error: Error: refused');
    const { ui } = makeUi();
    ui.state.isGM = () => true;
    ui.state.initiative = { active: false, round: 0, current_index: 0, order: [] };
    const errors = vi.fn();
    window.addEventListener(VTT_EVENTS.ERROR, errors);
    await expect(addTokenToInitiative(ui, 'tm')).resolves.toBeUndefined();
    window.removeEventListener(VTT_EVENTS.ERROR, errors);
    expect(errors).toHaveBeenCalled();
  });
});

describe('removing the current combatant', () => {
  it('hands the turn on with fresh pips, wrapping into the next round', async () => {
    const { ui } = makeUi({ currentIndex: 1, reject: false });
    ui.state.isGM = () => true;
    await removeFromInitiative(ui, 'to');
    const saved = ui.state.updateInitiative.mock.calls[0][0];
    expect(saved.order.map((e) => e.id)).toEqual(['e-mine']);
    expect(saved).toMatchObject({ current_index: 0, round: 2 });
    expect(saved.order[0].action_used).toBe(false);
  });

  it('keeps the current combatant when an earlier one is removed', async () => {
    const { ui } = makeUi({ currentIndex: 1, reject: false });
    ui.state.isGM = () => true;
    await removeFromInitiative(ui, 'tm');
    const saved = ui.state.updateInitiative.mock.calls[0][0];
    expect(saved).toMatchObject({ current_index: 0, round: 1 });
    expect(saved.order[0].action_used).toBe(true);
  });
});
