/**
 * Guide actions: a check rolls through the dice path, lands in a band and applies
 * its effects; Continue writes the next position; Start, Stop and Reset move the run.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { guidesSignal, guideProgressSignal } from '../state/signals.js';
import { VTT_EVENTS, LOG_KINDS } from '../utils/constants.js';
import { rollCheck, moveGuide, startGuide, stopGuide, actingCharacter } from '../ui/guides/guide-actions.js';

const rollUnder = { dice: { check: '3d6', target: 'at_or_under' } };
const rollOver = { dice: { check: '1d20', target: 'at_or_over' } };

function makeUi({ ruleset = rollUnder, total = 9, isGM = true, character = { id: 'c1', name: 'Ann', fp_current: 5, fp_max: 10 } } = {}) {
  const progress = new Map();
  return {
    progress,
    ui: {
      widgetManager: { userId: '@me:s' },
      diceRoller: { roll: vi.fn(() => ({ formula: ruleset.dice.check, rolls: [total], modifier: 0, result: total })) },
      patchEntity: vi.fn().mockResolvedValue(undefined),
      _log: vi.fn(),
      _toast: vi.fn(),
      chat: { _send: vi.fn() },
      state: {
        isGM: () => isGM,
        settings: { systemConfig: ruleset },
        getCurrentCharacter: () => character,
        characters: new Map(character ? [[character.id, character]] : []),
        canEditEntity: () => true,
        tickClock: vi.fn().mockResolvedValue({ name: 'Doom', filled: 1, segments: 6 }),
        setGuideProgress: vi.fn(async (key, position) => { progress.set(key, position); guideProgressSignal.value = new Map(progress); }),
      },
    },
  };
}

const check = (over = {}) => ({
  label: 'Dodge', target: 12, modifiers: [{ label: 'dark', value: -2 }],
  bands: [
    { min_margin: 0, text: 'You duck.', effects: [{ field: 'fp_current', delta: -1 }] },
    { text: 'It lands.', effects: [{ clock_id: 'doom', delta: 1 }] },
  ],
  ...over,
});

let rolls;
const onRoll = (e) => rolls.push(e.detail);
beforeEach(() => { rolls = []; window.addEventListener(VTT_EVENTS.DICE_ROLL_RESULT, onRoll); });
afterEach(() => { window.removeEventListener(VTT_EVENTS.DICE_ROLL_RESULT, onRoll); });

describe('rollCheck', () => {
  it('rolls the ruleset check, adds the modifiers to the target and takes the margin from the ruleset direction', async () => {
    const { ui } = makeUi({ total: 8 });
    const result = await rollCheck(ui, check());
    expect(ui.diceRoller.roll).toHaveBeenCalledWith('3d6');
    expect(rolls[0]).toMatchObject({ total: 8, label: 'Dodge, target 10' });
    expect(result).toMatchObject({ total: 8, target: 10, margin: 2, text: 'You duck.' });
  });

  it('flips the same check on a roll-over ruleset', async () => {
    const win = await rollCheck(makeUi({ ruleset: rollOver, total: 15 }).ui, check());
    const lose = await rollCheck(makeUi({ ruleset: rollOver, total: 9 }).ui, check());
    expect(win).toMatchObject({ margin: 5, text: 'You duck.' });
    expect(lose).toMatchObject({ margin: -1, text: 'It lands.' });
  });

  it('applies a field effect to the acting character, held at its max', async () => {
    const { ui } = makeUi({ total: 8, character: { id: 'c1', fp_current: 10, fp_max: 10 } });
    await rollCheck(ui, check({ bands: [{ text: 'x', effects: [{ field: 'fp_current', delta: 3 }] }] }));
    expect(ui.patchEntity).toHaveBeenCalledWith('c1', { fp_current: 10 });
  });

  it('ticks a clock for the GM and leaves it to the GM otherwise', async () => {
    const gm = makeUi({ total: 20 });
    await rollCheck(gm.ui, check());
    expect(gm.ui.state.tickClock).toHaveBeenCalledWith('doom', 1);
    const player = makeUi({ total: 20, isGM: false });
    await rollCheck(player.ui, check());
    expect(player.ui.state.tickClock).not.toHaveBeenCalled();
  });

  it('reads the target from a sheet field of the acting character', async () => {
    const { ui } = makeUi({ total: 11, character: { id: 'c1', attributes: { dx: 12 } } });
    const result = await rollCheck(ui, check({ target: undefined, field: 'attributes.dx', modifiers: [] }));
    expect(result.target).toBe(12);
  });

  it('does not roll a field check when there is no character with that field', async () => {
    const { ui } = makeUi({ character: null });
    expect(await rollCheck(ui, check({ target: undefined, field: 'attributes.dx' }))).toBeNull();
    expect(ui.diceRoller.roll).not.toHaveBeenCalled();
    expect(ui._toast).toHaveBeenCalled();
  });

  it('says so when an effect names a field the sheet does not hold', async () => {
    const { ui } = makeUi({ total: 8 });
    await rollCheck(ui, check({ bands: [{ text: 'x', effects: [{ field: 'sanity', delta: -1 }] }] }));
    expect(ui.patchEntity).not.toHaveBeenCalled();
    expect(ui._toast.mock.calls.flat().join(' ')).toContain('sanity');
  });

  it('logs the band text escaped, as a scene line, and sends it to chat', async () => {
    const { ui } = makeUi({ total: 8 });
    await rollCheck(ui, check({ label: '<i>Dodge</i>', bands: [{ text: '<b>x</b>', effects: [] }] }));
    const [kind, html] = ui._log.mock.calls[0];
    expect(kind).toBe(LOG_KINDS.SCENE);
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(html).not.toContain('<i>');
    expect(ui.chat._send).toHaveBeenCalled();
  });

  it('returns the numbers with no text when no band matches', async () => {
    const { ui } = makeUi({ total: 15 });
    const result = await rollCheck(ui, check({ bands: [{ min_margin: 0, text: 'ok', effects: [] }] }));
    expect(result).toMatchObject({ margin: -5, text: '' });
    expect(ui._log).not.toHaveBeenCalled();
  });
});

describe('actingCharacter', () => {
  const mine = { id: 'mine', player_user_id: '@me:s' };
  const theirs = { id: 'theirs', player_user_id: '@other:s' };
  const state = (current) => ({
    getCurrentCharacter: () => current,
    characters: new Map([[mine.id, mine], [theirs.id, theirs]]),
    canEditEntity: (c) => c.player_user_id === '@me:s',
  });

  it('uses the selected sheet when this user may edit it', () => {
    expect(actingCharacter(state(mine))).toBe(mine);
  });

  it('falls back to a sheet this user may edit when the selected one is another player\'s', () => {
    expect(actingCharacter(state(theirs))).toBe(mine);
  });
});

describe('the line of a check', () => {
  it('says for which character the dice fell', async () => {
    const { ui } = makeUi();
    await rollCheck(ui, check());
    expect(rolls.at(-1).characterId).toBe(actingCharacter(ui.state).id);
  });

  it('puts a colon between the name and what happened', async () => {
    const { ui } = makeUi();
    ui.chat = { _send: vi.fn() };
    await rollCheck(ui, check({ label: 'Spot the watchers', bands: [{ text: 'One shape moves.', effects: [] }] }));
    expect(ui._log).toHaveBeenCalledWith('scene', '<b>Spot the watchers:</b> One shape moves.');
    expect(ui.chat._send).toHaveBeenCalledWith('**Spot the watchers:** One shape moves.');
  });
});

describe('moveGuide', () => {
  const guide = { id: 'g1', pace: 'self', beats: [{ id: 'b1', unlocks: [], choices: [] }, { id: 'b2', unlocks: [], choices: [] }] };

  it('writes the next position under the key of this user and pace', async () => {
    const { ui } = makeUi();
    await moveGuide(ui, guide, { beat_id: 'b1', done: [], active: true });
    expect(ui.state.setGuideProgress).toHaveBeenCalledWith('g1:@me:s', { beat_id: 'b2', done: ['b1'], active: true });
    await moveGuide(ui, { ...guide, pace: 'gm' }, { beat_id: 'b1', done: [], active: true });
    expect(ui.state.setGuideProgress).toHaveBeenLastCalledWith('g1', { beat_id: 'b2', done: ['b1'], active: true });
  });
});

describe('startGuide and stopGuide', () => {
  const guide = (id) => ({ id, name: id, pace: 'gm', disclosure: false, beats: [{ id: 'b1', title: 't', text: '', unlocks: [], checks: [], choices: [] }] });

  beforeEach(() => {
    guidesSignal.value = new Map([['g1', guide('g1')], ['g2', guide('g2')]]);
    guideProgressSignal.value = new Map();
  });
  afterEach(() => {
    guidesSignal.value = new Map();
    guideProgressSignal.value = new Map();
  });

  it('starts at the first beat and switches off any other running guide', async () => {
    const { ui, progress } = makeUi();
    progress.set('g2', { beat_id: 'b1', done: [], active: true });
    guideProgressSignal.value = new Map(progress);
    await startGuide(ui, guide('g1'));
    expect(progress.get('g1')).toEqual({ beat_id: 'b1', done: [], active: true });
    expect(progress.get('g2').active).toBe(false);
  });

  it('stops by switching off and keeps the place, and Start resumes there', async () => {
    const { ui, progress } = makeUi();
    progress.set('g1', { beat_id: 'b1', done: ['x'], active: true });
    guideProgressSignal.value = new Map(progress);
    await stopGuide(ui, guide('g1'));
    expect(progress.get('g1')).toEqual({ beat_id: 'b1', done: ['x'], active: false });
    await startGuide(ui, guide('g1'));
    expect(progress.get('g1')).toEqual({ beat_id: 'b1', done: ['x'], active: true });
  });
});
