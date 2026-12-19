/**
 * Clocks: schema, GM-gated writers, tick clamping and the player-side drop of
 * GM-only clocks.
 */
import { describe, it, expect, vi } from 'vitest';
import { StateManager } from '../state/StateManager.js';
import { shouldDropForVisibility } from '../state/stateManager-yjs-bridges.js';
import { validateClock } from '../utils/schemas/content.js';
import { validateStateEvent } from '../utils/schemas.js';
import { EVENT_TYPES } from '../utils/constants.js';
import { VTTError, ErrorType } from '../utils/errorHandling.js';

const ME = '@me:s';

function mkSM({ gm = true } = {}) {
  const widgetManager = { sendStateEvent: vi.fn(), userId: ME, isWidgetStub: true, roomId: '!r:s' };
  const sm = new StateManager(widgetManager, null);
  if (gm) sm.powerLevels = { users: { [ME]: 50 } };
  return sm;
}

const clock = (over = {}) => ({ id: 'clk-1', name: 'Doom', segments: 6, filled: 0, gm_only: true, ...over });

describe('validateClock', () => {
  it('accepts a full clock', () => {
    expect(validateClock(clock())).toBe(true);
  });

  it.each([
    ['empty name', { name: '' }],
    ['one segment', { segments: 1 }],
    ['thirteen segments', { segments: 13 }],
    ['fractional segments', { segments: 4.5 }],
    ['negative filled', { filled: -1 }],
    ['filled above segments', { segments: 4, filled: 5 }],
    ['fractional filled', { filled: 1.5 }],
    ['non-boolean gm_only', { gm_only: 'yes' }],
    ['name over 200 characters', { name: 'x'.repeat(201) }],
  ])('rejects %s', (_label, over) => {
    expect(() => validateClock(clock(over))).toThrow(VTTError);
  });

  it('is wired into validateStateEvent', () => {
    expect(() => validateStateEvent(EVENT_TYPES.CLOCK, clock({ segments: 99 }))).toThrow(VTTError);
  });
});

describe('clock writers', () => {
  it('addClock stores the clock for the GM', async () => {
    const sm = mkSM();
    await sm.addClock(clock());
    expect(sm.yjs.clocksMap.get('clk-1').name).toBe('Doom');
  });

  it('addClock rejects a player and writes nothing', async () => {
    const sm = mkSM({ gm: false });
    await expect(sm.addClock(clock())).rejects.toMatchObject({ type: ErrorType.PERMISSION });
    expect(sm.yjs.clocksMap.size).toBe(0);
  });

  it('addClock rejects an invalid clock', async () => {
    const sm = mkSM();
    await expect(sm.addClock(clock({ segments: 1 }))).rejects.toThrow(VTTError);
  });

  it('updateClock merges a patch and keeps the id', async () => {
    const sm = mkSM();
    await sm.addClock(clock());
    await sm.updateClock('clk-1', { name: 'Dawn', id: 'other' });
    expect(sm.yjs.clocksMap.get('clk-1')).toMatchObject({ id: 'clk-1', name: 'Dawn', segments: 6 });
  });

  it('updateClock rejects a player', async () => {
    const sm = mkSM();
    await sm.addClock(clock());
    sm.powerLevels = { users: {} };
    await expect(sm.updateClock('clk-1', { name: 'x' })).rejects.toMatchObject({ type: ErrorType.PERMISSION });
    expect(sm.yjs.clocksMap.get('clk-1').name).toBe('Doom');
  });

  it('removeClock deletes it and rejects a player', async () => {
    const sm = mkSM();
    await sm.addClock(clock());
    sm.powerLevels = { users: {} };
    await expect(sm.removeClock('clk-1')).rejects.toMatchObject({ type: ErrorType.PERMISSION });
    sm.powerLevels = { users: { [ME]: 50 } };
    await sm.removeClock('clk-1');
    expect(sm.yjs.clocksMap.has('clk-1')).toBe(false);
  });

  it('tickClock moves one segment and returns the new clock', async () => {
    const sm = mkSM();
    await sm.addClock(clock({ filled: 2 }));
    const next = await sm.tickClock('clk-1', 1);
    expect(next.filled).toBe(3);
    expect(sm.yjs.clocksMap.get('clk-1').filled).toBe(3);
    expect((await sm.tickClock('clk-1', -1)).filled).toBe(2);
  });

  it('tickClock stops at both ends and returns null when nothing changes', async () => {
    const sm = mkSM();
    await sm.addClock(clock({ filled: 6 }));
    expect(await sm.tickClock('clk-1', 1)).toBeNull();
    await sm.updateClock('clk-1', { filled: 0 });
    expect(await sm.tickClock('clk-1', -1)).toBeNull();
    expect(sm.yjs.clocksMap.get('clk-1').filled).toBe(0);
  });

  it('tickClock rejects a player', async () => {
    const sm = mkSM();
    await sm.addClock(clock());
    sm.powerLevels = { users: {} };
    await expect(sm.tickClock('clk-1', 1)).rejects.toMatchObject({ type: ErrorType.PERMISSION });
  });
});

describe('GM-only clocks are not mirrored to players', () => {
  const player = { powerLevels: { users: {} }, widgetManager: { userId: ME } };
  const gm = { powerLevels: { users: { [ME]: 50 } }, widgetManager: { userId: ME } };

  it('drops a gm_only clock for a player', () => {
    expect(shouldDropForVisibility(player, 'clocks', clock({ gm_only: true }))).toBe(true);
  });

  it('keeps a shown clock for a player and every clock for the GM', () => {
    expect(shouldDropForVisibility(player, 'clocks', clock({ gm_only: false }))).toBe(false);
    expect(shouldDropForVisibility(gm, 'clocks', clock({ gm_only: true }))).toBe(false);
  });
});
