/**
 * The queue's local power-level gate follows the Matrix spec: a state
 * event falls back to state_default, never to events_default.
 */
import { describe, it, expect, vi } from 'vitest';
import { sendStateEvent } from '../state/queue.js';

describe('sendStateEvent power-level gate', () => {
  it('refuses an unlisted state type when state_default is above the user level', async () => {
    const widgetSend = vi.fn();
    const sm = {
      widgetManager: { userId: '@p:x', sendStateEvent: widgetSend },
      powerLevels: { users: { '@gm:x': 100 }, users_default: 0, events: {}, events_default: 0, state_default: 50 },
      lastSentState: new Map(),
      _retryQueue: new Map(),
    };
    await expect(sendStateEvent(sm, 'com.vtt.unlisted', 'k', { a: 1 })).rejects.toMatchObject({ type: 'permission' });
    expect(widgetSend).not.toHaveBeenCalled();
  });
});
