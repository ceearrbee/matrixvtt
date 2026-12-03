import { describe, it, expect, vi } from 'vitest';
import { StateManager } from '../state/StateManager.js';
import { isGM } from '../state/reader.js';
import { ErrorType } from '../utils/errorHandling.js';

const ME = '@me:s';

function mkSM(powerLevels) {
  const widgetManager = { sendStateEvent: vi.fn(async () => 'evt-1'), userId: ME, roomId: '!r:s' };
  const sm = new StateManager(widgetManager, null);
  sm.powerLevels = powerLevels;
  return sm;
}

async function errorTypeFrom(promise) {
  try {
    await promise;
  } catch (err) {
    return err.type;
  }
  return null;
}

describe('NPC writes follow the same GM level as reader.isGM', () => {
  it('refuses an NPC write before power levels arrive, as isGM does', async () => {
    const sm = mkSM(null);
    expect(isGM(sm)).toBe(false);
    expect(await errorTypeFrom(sm.updateNPC('n1', { id: 'n1', name: 'Orc' }))).toBe(ErrorType.PERMISSION);
  });

  it('refuses an NPC write when the users map is empty and the default is below GM', async () => {
    const sm = mkSM({ users: {}, users_default: 0 });
    expect(isGM(sm)).toBe(false);
    expect(await errorTypeFrom(sm.updateNPC('n1', { id: 'n1', name: 'Orc' }))).toBe(ErrorType.PERMISSION);
  });

  it('allows an NPC write when users_default reaches the GM level', async () => {
    const sm = mkSM({ users: {}, users_default: 50 });
    expect(isGM(sm)).toBe(true);
    expect(await errorTypeFrom(sm.updateNPC('n1', { id: 'n1', name: 'Orc' }))).toBe(null);
  });

  it('allows an NPC write for a user listed at the GM level', async () => {
    const sm = mkSM({ users: { [ME]: 100 } });
    expect(await errorTypeFrom(sm.updateNPC('n1', { id: 'n1', name: 'Orc' }))).toBe(null);
  });
});
