// Players may draw unless the GM turns players_can_draw off. Every stroke
// carries its author; players erase only their own strokes, GMs any.
import { describe, it, expect, vi } from 'vitest';
import { StateManager } from '../state/StateManager.js';
import { ErrorType } from '../utils/errorHandling.js';

const ME = '@me:s';
const OTHER = '@other:s';

function mkSM({ gm = false, settings = {} } = {}) {
  const widgetManager = { sendStateEvent: vi.fn(async () => 'evt-1'), userId: ME, isWidgetStub: true, roomId: '!r:s' };
  const sm = new StateManager(widgetManager, null);
  sm.settings = { name: 'S', system: 'generic', grid_px: 40, ...settings };
  sm.powerLevels = { users: { [ME]: gm ? 50 : 0, '@gm:s': 100 } };
  return sm;
}

const stroke = (id, extra = {}) => ({ id, type: 'line', points: [0, 0, 10, 10], ...extra });

async function permissionError(promise) {
  try { await promise; } catch (e) { return e.type; }
  return null;
}

describe('player drawing', () => {
  it('lets a player add a stroke stamped with their user id', async () => {
    const sm = mkSM();
    await sm.addDrawing(stroke('s1', { author_id: OTHER }));
    expect(sm.yjs.drawingsArray.toArray()).toEqual([expect.objectContaining({ id: 's1', author_id: ME })]);
  });

  it('stamps the GM as author too', async () => {
    const sm = mkSM({ gm: true });
    await sm.addDrawing(stroke('s1'));
    expect(sm.yjs.drawingsArray.get(0).author_id).toBe(ME);
  });

  it('refuses a player stroke when the GM turned player drawing off', async () => {
    const sm = mkSM({ settings: { players_can_draw: false } });
    expect(await permissionError(sm.addDrawing(stroke('s1')))).toBe(ErrorType.PERMISSION);
    expect(sm.yjs.drawingsArray.length).toBe(0);
  });

  it('still lets the GM draw with player drawing off', async () => {
    const sm = mkSM({ gm: true, settings: { players_can_draw: false } });
    await sm.addDrawing(stroke('s1'));
    expect(sm.yjs.drawingsArray.length).toBe(1);
  });

  it('lets a player erase their own stroke but not someone else\'s', async () => {
    const sm = mkSM();
    sm.yjs.drawingsArray.push([stroke('mine', { author_id: ME }), stroke('theirs', { author_id: OTHER }), stroke('old')]);
    await sm.removeDrawing('mine');
    expect(await permissionError(sm.removeDrawing('theirs'))).toBe(ErrorType.PERMISSION);
    expect(await permissionError(sm.removeDrawing('old'))).toBe(ErrorType.PERMISSION);
    expect(sm.yjs.drawingsArray.toArray().map((s) => s.id)).toEqual(['theirs', 'old']);
  });

  it('lets the GM erase any stroke', async () => {
    const sm = mkSM({ gm: true });
    sm.yjs.drawingsArray.push([stroke('theirs', { author_id: OTHER })]);
    await sm.removeDrawing('theirs');
    expect(sm.yjs.drawingsArray.length).toBe(0);
  });

  it('keeps clear GM-only', async () => {
    expect(await permissionError(mkSM().clearDrawings())).toBe(ErrorType.PERMISSION);
  });

  it('undoes only the player\'s own stroke, never one that arrived from someone else', async () => {
    const sm = mkSM();
    const arr = sm.yjs.drawingsArray;
    arr.doc.transact(() => arr.push([stroke('theirs', { author_id: OTHER })]), 'remote');
    await sm.addDrawing(stroke('mine'));
    sm.undoDrawing();
    sm.undoDrawing();
    expect(arr.toArray().map((s) => s.id)).toEqual(['theirs']);
  });

  it('answers canDraw and canRemoveMark for the UI', () => {
    const player = mkSM();
    expect(player.canDraw()).toBe(true);
    expect(player.canRemoveMark(stroke('a', { author_id: ME }))).toBe(true);
    expect(player.canRemoveMark(stroke('b', { author_id: OTHER }))).toBe(false);
    expect(mkSM({ settings: { players_can_draw: false } }).canDraw()).toBe(false);
    expect(mkSM({ gm: true, settings: { players_can_draw: false } }).canDraw()).toBe(true);
  });
});
