/**
 * StateManager.destroy() must call the SubscriptionManager's real cleanup
 * method. Previously called the non-existent `unsubscribeAll()`, crashing
 * session start because app-client.js runs destroy() at the top of initVTT
 * to tear down any previous session.
 */

import { describe, it, expect, vi } from 'vitest';
import { StateManager } from '../StateManager.js';
import { createMockWidgetManager } from '../../../tests/mocks/widgetManager.mock.js';

describe('StateManager.destroy', () => {
  it('calls subscriptionManager.destroy (not unsubscribeAll)', () => {
    const wm = createMockWidgetManager({ isWidgetStub: true });
    const sub = {
      destroy: vi.fn(),
      subscribe: vi.fn(),
    };
    const sm = new StateManager(wm, sub);

    expect(() => sm.destroy()).not.toThrow();
    expect(sub.destroy).toHaveBeenCalledTimes(1);
  });
});
