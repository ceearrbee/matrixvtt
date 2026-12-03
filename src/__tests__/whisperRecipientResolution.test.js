import { describe, it, expect, vi, beforeEach } from 'vitest';
import { sendChatMessage } from '../ui/chat-send.js';
import {
  speakAsSignal, chatModeSignal, chatToneSignal,
  replyContextSignal, activeSceneSignal,
} from '../state/ui-signals.js';

function makeUi(roomMembers) {
  const sendRoomEvent = vi.fn().mockResolvedValue({ event_id: '$evt:m' });
  return {
    widgetManager: { userId: '@me:home.org', sendRoomEvent },
    state: {
      tokens: new Map(),
      isGM: () => true,
      roomMembers,
      sendRoomEvent,
    },
    _findTokenForSender: () => null,
    _log: vi.fn(),
    _toast: vi.fn(),
    mapRenderer: null,
  };
}

describe('Item 3C: whisper recipient resolution', () => {
  beforeEach(() => {
    chatModeSignal.value = 'say';
    chatToneSignal.value = null;
    speakAsSignal.value = '';
    replyContextSignal.value = null;
    activeSceneSignal.value = null;
  });

  it('resolves @localpart to full @user:server ID', async () => {
    const ui = makeUi([
      { userId: '@me:home.org', displayname: 'GM' },
      { userId: '@alice:home.org', displayname: 'Alice' },
    ]);
    const ok = await sendChatMessage(ui, '/w @alice psst');
    expect(ok).toBe(true);
    expect(ui.state.sendRoomEvent).toHaveBeenCalledOnce();
    expect(ui.state.sendRoomEvent.mock.calls[0][1].whisper_to).toBe('@alice:home.org');
  });

  it('resolves bare localpart and unique displayname to canonical @user:server ID', async () => {
    const ui = makeUi([
      { userId: '@me:home.org', displayname: 'GM' },
      { userId: '@u42:home.org', displayname: 'Sylva' },
      { userId: '@bob:home.org', displayname: 'Robert' },
    ]);
    await sendChatMessage(ui, '/w bob secret');
    expect(ui.state.sendRoomEvent.mock.calls[0][1].whisper_to).toBe('@bob:home.org');

    await sendChatMessage(ui, '/w Sylva secret 2');
    expect(ui.state.sendRoomEvent.mock.calls[1][1].whisper_to).toBe('@u42:home.org');
  });

  it('rejects unknown recipient with an error notice and does not send or log whisper', async () => {
    const ui = makeUi([
      { userId: '@me:home.org', displayname: 'GM' },
      { userId: '@alice:home.org', displayname: 'Alice' },
    ]);
    const ok = await sendChatMessage(ui, '/w @nobody hello');
    expect(ok).toBe(false);
    expect(ui.state.sendRoomEvent).not.toHaveBeenCalled();
    expect(ui._log).not.toHaveBeenCalled();
    expect(ui._toast).toHaveBeenCalledWith(expect.stringContaining('@nobody'), 'error');
  });

  it('rejects ambiguous localpart or displayname across multiple members', async () => {
    const ui = makeUi([
      { userId: '@me:home.org', displayname: 'GM' },
      { userId: '@alice:m1.org', displayname: 'Alex' },
      { userId: '@alice:m2.org', displayname: 'Alex' },
    ]);
    const ok1 = await sendChatMessage(ui, '/w @alice hello');
    expect(ok1).toBe(false);
    expect(ui.state.sendRoomEvent).not.toHaveBeenCalled();
    expect(ui._toast).toHaveBeenCalledWith(expect.stringContaining('Multiple'), 'error');

    ui._toast.mockClear();
    const ok2 = await sendChatMessage(ui, '/w Alex hello');
    expect(ok2).toBe(false);
    expect(ui.state.sendRoomEvent).not.toHaveBeenCalled();
    expect(ui._toast).toHaveBeenCalledWith(expect.stringContaining('Multiple'), 'error');
  });
});
