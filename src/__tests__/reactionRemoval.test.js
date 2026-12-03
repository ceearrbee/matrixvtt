/**
 * Removing your own reaction redacts it. Widget mode must request the
 * redaction capability, and a failure toast must name the reaction.
 */
import { describe, it, expect, vi } from 'vitest';
import { buildCapabilities } from '../widget/capabilities.js';
import { toggleReaction } from '../ui/reactions.js';

describe('removing a reaction', () => {
  it('widget mode requests the redaction send capability', () => {
    expect(buildCapabilities()).toContain('org.matrix.msc2762.send.event:m.room.redaction');
  });

  it('a failed redaction toasts about the reaction, not a message', async () => {
    expectConsoleError('[describeError] Could not remove the reaction');
    const ui = {
      _toast: vi.fn(),
      widgetManager: { userId: '@me:s', redactEvent: vi.fn().mockRejectedValue(new Error('denied')) },
    };
    await toggleReaction(ui, { eventId: '$msg' }, { key: '👍', senders: ['@me:s'], myReactionEventId: '$r' });
    expect(ui.widgetManager.redactEvent).toHaveBeenCalledWith('$r');
    const [text] = ui._toast.mock.calls[0];
    expect(text).toMatch(/Could not remove the reaction/);
  });

  it('reacting to someone else sends an annotation', async () => {
    const ui = {
      widgetManager: { userId: '@me:s', redactEvent: vi.fn() },
      state: { sendRoomEvent: vi.fn().mockResolvedValue({}) },
    };
    await toggleReaction(ui, { eventId: '$msg' }, { key: '👍', senders: ['@you:s'] });
    expect(ui.state.sendRoomEvent).toHaveBeenCalledWith('m.reaction', {
      'm.relates_to': { rel_type: 'm.annotation', event_id: '$msg', key: '👍' },
    });
  });
});
