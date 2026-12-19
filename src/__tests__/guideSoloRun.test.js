/**
 * One person, who is the GM of their own room, plays a self-paced guide to the
 * end through the real writers: locks lift beat by beat and a check changes the sheet.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { StateManager } from '../state/StateManager.js';
import { guidesSignal, guideProgressSignal } from '../state/signals.js';
import { GUIDE_AREAS } from '../utils/constants.js';
import { startGuide, moveGuide, rollCheck } from '../ui/guides/guide-actions.js';
import { isAreaLocked, runningFor } from '../ui/guides/guide-view.js';

const ME = '@solo:s';
const beat = (id, over = {}) => ({ id, title: id, text: '', unlocks: [], checks: [], choices: [], ...over });
const guide = {
  id: 'intro', name: 'Intro', pace: 'self', disclosure: true,
  beats: [
    beat('b1', { unlocks: ['chat'] }),
    beat('b2', { unlocks: ['dice'], checks: [{
      label: 'Dodge', target: 10, modifiers: [], bands: [{ min_margin: 0, text: 'You duck.', effects: [{ field: 'fp_current', delta: -1 }] }],
    }] }),
    beat('b3', { unlocks: ['sheet'] }),
  ],
};

function room() {
  const sm = new StateManager({ sendStateEvent: vi.fn(), userId: ME, isWidgetStub: true, roomId: '!r:s' }, null);
  sm.powerLevels = { users: { [ME]: 50 } };
  sm.settings = { systemConfig: { dice: { check: '3d6', target: 'at_or_under' } } };
  sm.characters.set('c1', { id: 'c1', name: 'Ann', fp_current: 5, fp_max: 10 });
  sm.selectedCharacterId = 'c1';
  const ui = /** @type {any} */ ({
    state: sm, widgetManager: sm.widgetManager,
    diceRoller: { roll: () => ({ formula: '3d6', rolls: [8], modifier: 0, result: 8 }) },
    patchEntity: vi.fn(), _log: vi.fn(), _toast: vi.fn(),
  });
  // No Matrix sync in a unit test, so the signals are filled from the Yjs maps by hand.
  const pull = () => {
    guidesSignal.value = new Map(sm.yjs.guidesMap);
    guideProgressSignal.value = new Map(sm.yjs.guideProgressMap);
  };
  return { sm, ui, pull };
}

afterEach(() => {
  guidesSignal.value = new Map();
  guideProgressSignal.value = new Map();
});

describe('a solo GM playing a self-paced guide', () => {
  it('starts it, is locked like a player, and plays it to the end', async () => {
    const { sm, ui, pull } = room();
    await sm.addGuide(guide);
    await startGuide(ui, guide);
    pull();

    expect(runningFor(ui).position.beat_id).toBe('b1');
    expect(isAreaLocked(ui, 'dice')).toBe(true);
    expect(isAreaLocked(ui, 'chat')).toBe(false);

    await moveGuide(ui, guide, runningFor(ui).position);
    pull();
    expect(runningFor(ui).position.beat_id).toBe('b2');
    expect(isAreaLocked(ui, 'dice')).toBe(false);

    const result = await rollCheck(ui, guide.beats[1].checks[0]);
    expect(result.text).toBe('You duck.');
    expect(ui.patchEntity).toHaveBeenCalledWith('c1', { fp_current: 4 });

    await moveGuide(ui, guide, runningFor(ui).position);
    pull();
    expect(isAreaLocked(ui, 'sheet')).toBe(false);

    await moveGuide(ui, guide, runningFor(ui).position);
    pull();
    expect(runningFor(ui)).toBeNull();
    expect(GUIDE_AREAS.some((area) => isAreaLocked(ui, area))).toBe(false);
    expect(sm.yjs.guideProgressMap.get(`intro:${ME}`)).toEqual({ beat_id: 'b3', done: ['b1', 'b2', 'b3'], active: false });
  });
});
