/**
 * GM side of guest mode: "Let players join as guests" writes
 * m.room.guest_access and m.room.join_rules together, in an order that
 * never leaves a half-open room, the same way in standalone and widget
 * mode. `public` stays out of setJoinRule.
 */
import { describe, it, expect, vi } from 'vitest';
import { ClientManager } from '../client/ClientManager.js';
import { WidgetManager } from '../widget/WidgetManager.js';
import { setGuestAccess } from '../widget/room-adapter.js';
import { buildCapabilities } from '../widget/capabilities.js';
import { guestAccessStateEvents, assertJoinRule } from '../utils/join-rules.js';
import { guestAccessFrom } from '../ui/invite-player.js';
import { EVENT_TYPES } from '../utils/constants.js';

const JOIN = (join_rule) => ({ type: EVENT_TYPES.JOIN_RULES, content: { join_rule } });
const GUEST = (guest_access) => ({ type: EVENT_TYPES.GUEST_ACCESS, content: { guest_access } });

describe('guestAccessStateEvents', () => {
  it('opens guest access before widening the join rule', () => {
    expect(guestAccessStateEvents(true)).toEqual([GUEST('can_join'), JOIN('public')]);
  });

  it('narrows the join rule to knock before forbidding guests', () => {
    expect(guestAccessStateEvents(false)).toEqual([JOIN('knock'), GUEST('forbidden')]);
  });

  it('does not make public settable through setJoinRule', () => {
    expect(() => assertJoinRule('public')).toThrow();
  });
});

describe('guestAccessFrom', () => {
  it('is true only for a public room that lets guests join', () => {
    expect(guestAccessFrom([JOIN('public'), GUEST('can_join')])).toBe(true);
  });

  it.each([
    ['public but guests forbidden', [JOIN('public'), GUEST('forbidden')]],
    ['can_join but not public', [JOIN('knock'), GUEST('can_join')]],
    ['no guest event', [JOIN('public')]],
    ['no state', null],
  ])('is false for %s', (_name, state) => {
    expect(guestAccessFrom(state)).toBe(false);
  });
});

describe('ClientManager.setGuestAccess', () => {
  it('sends both state events in order', async () => {
    const cm = Object.create(ClientManager.prototype);
    cm.sendStateEvent = vi.fn().mockResolvedValue({});
    await cm.setGuestAccess(true);
    expect(cm.sendStateEvent.mock.calls).toEqual([
      [EVENT_TYPES.GUEST_ACCESS, '', { guest_access: 'can_join' }],
      [EVENT_TYPES.JOIN_RULES, '', { join_rule: 'public' }],
    ]);
  });

  it('leaves the join rule alone when the first send fails', async () => {
    const cm = Object.create(ClientManager.prototype);
    cm.sendStateEvent = vi.fn().mockRejectedValue(new Error('M_FORBIDDEN'));
    await expect(cm.setGuestAccess(true)).rejects.toThrow('M_FORBIDDEN');
    expect(cm.sendStateEvent).toHaveBeenCalledOnce();
  });
});

describe('widget parity', () => {
  it('writes the same events through the widget API', async () => {
    const wm = { sendStateEvent: vi.fn().mockResolvedValue({}) };
    await setGuestAccess(wm, false);
    expect(wm.sendStateEvent.mock.calls).toEqual([
      [EVENT_TYPES.JOIN_RULES, '', { join_rule: 'knock' }],
      [EVENT_TYPES.GUEST_ACCESS, '', { guest_access: 'forbidden' }],
    ]);
  });

  it('WidgetManager exposes setGuestAccess like ClientManager', () => {
    expect(typeof WidgetManager.prototype.setGuestAccess).toBe('function');
    expect(typeof ClientManager.prototype.setGuestAccess).toBe('function');
  });

  it('asks the host for read and write access to m.room.guest_access', () => {
    const caps = buildCapabilities();
    expect(caps).toContain(`org.matrix.msc2762.receive.state_event:${EVENT_TYPES.GUEST_ACCESS}`);
    expect(caps).toContain(`org.matrix.msc2762.send.state_event:${EVENT_TYPES.GUEST_ACCESS}`);
  });
});
