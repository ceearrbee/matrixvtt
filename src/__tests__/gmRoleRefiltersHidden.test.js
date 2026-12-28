/**
 * Hidden entries are dropped as they arrive. Data that lands before the room's
 * power levels must come back once the viewer turns out to be a GM.
 */
import { describe, it, expect } from 'vitest';
import { StateManager } from '../state/StateManager.js';
import { handleStateEvent } from '../state/syncer.js';
import { SubscriptionManager } from '../widget/SubscriptionManager.js';
import { EVENT_TYPES } from '../utils/constants.js';

const ME = '@me:s';
const levels = (level) => ({ type: EVENT_TYPES.POWER_LEVELS, content: { users: { [ME]: level } } });

function makeState() {
  const sm = new StateManager({ userId: ME, getApi: () => null }, new SubscriptionManager());
  sm.yjs.doc.transact(() => {
    sm.yjs.clocksMap.set('clock-1', { id: 'clock-1', name: 'Doom', segments: 4, filled: 1, gm_only: true });
    sm.yjs.npcsMap.set('npc-1', { id: 'npc-1', name: 'Scout', is_hidden: true });
  });
  return sm;
}

describe('a change of GM role and hidden entries', () => {
  it('shows the GM what arrived before the power levels', () => {
    const sm = makeState();
    expect(sm.clocks.has('clock-1')).toBe(false);

    handleStateEvent(sm, levels(100));
    expect(sm.clocks.get('clock-1').name).toBe('Doom');
    expect(sm.npcs.get('npc-1').name).toBe('Scout');
  });

  it('redraws what shows GM controls, which reads the settings', () => {
    const sm = makeState();
    handleStateEvent(sm, levels(100));
    const before = sm.settings;
    handleStateEvent(sm, levels(100));
    expect(sm.settings).toBe(before);
    handleStateEvent(sm, levels(0));
    expect(sm.settings).not.toBe(before);
    expect(sm.settings).toEqual(before);
  });

  it('takes hidden entries away from a GM who is demoted', () => {
    const sm = makeState();
    handleStateEvent(sm, levels(100));
    expect(sm.clocks.has('clock-1')).toBe(true);
    handleStateEvent(sm, levels(0));
    expect(sm.clocks.has('clock-1')).toBe(false);
    expect(sm.npcs.has('npc-1')).toBe(false);
  });
});
