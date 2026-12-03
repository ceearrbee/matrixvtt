/**
 * `sendPlainChatMessage` is for app-written lines (such as "Ask the GM"):
 * a bare m.text message. It must ignore what the composer is set to, so
 * the player's tone, persona, thread and pending reply are untouched.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { sendPlainChatMessage } from '../ui/chat-send.js';
import { EVENT_TYPES, LOG_KINDS } from '../utils/constants.js';
import {
  speakAsSignal, chatModeSignal, chatToneSignal, replyContextSignal, activeSceneSignal,
} from '../state/ui-signals.js';

function makeUi({ sendResult = { event_id: '$e1' }, fails = false } = {}) {
  const sendRoomEvent = fails
    ? vi.fn().mockRejectedValue(new Error('offline'))
    : vi.fn().mockResolvedValue(sendResult);
  return /** @type {any} */ ({
    widgetManager: { userId: '@bo:server' },
    state: { tokens: new Map(), sendRoomEvent },
    _log: vi.fn(),
    _findTokenForSender: vi.fn(() => null),
  });
}

const reply = { rootEventId: '$root', senderName: 'Ana' };
const scene = { eventId: '$scene', title: 'Tavern' };

describe('sendPlainChatMessage', () => {
  beforeEach(() => {
    chatModeSignal.value = 'say';
    chatToneSignal.value = null;
    speakAsSignal.value = '';
    replyContextSignal.value = null;
    activeSceneSignal.value = null;
  });

  it('sends exactly a plain m.text message through the state send path', async () => {
    const ui = makeUi();
    expect(await sendPlainChatMessage(ui, 'Hello there.')).toBe(true);
    expect(ui.state.sendRoomEvent).toHaveBeenCalledWith(EVENT_TYPES.ROOM_MESSAGE, {
      msgtype: 'm.text', body: 'Hello there.',
    });
  });

  it('ignores composer mode, tone, persona, scene and pending reply', async () => {
    chatModeSignal.value = 'ooc';
    chatToneSignal.value = { name: 'Shout', prefix: '[Shout]' };
    speakAsSignal.value = 'tok-1';
    replyContextSignal.value = reply;
    activeSceneSignal.value = scene;
    const ui = makeUi();

    await sendPlainChatMessage(ui, 'Hello there.');

    const [, content] = ui.state.sendRoomEvent.mock.calls[0];
    expect(content).toEqual({ msgtype: 'm.text', body: 'Hello there.' });
    expect(replyContextSignal.value).toBe(reply);
    expect(activeSceneSignal.value).toBe(scene);
    expect(chatModeSignal.value).toBe('ooc');
  });

  it('echoes the line into the sender log, since sync echo of own events is dropped', async () => {
    const ui = makeUi();
    await sendPlainChatMessage(ui, 'Hello there.');
    expect(ui._log).toHaveBeenCalledTimes(1);
    const [kind, html, opts] = ui._log.mock.calls[0];
    expect(kind).toBe(LOG_KINDS.CHAT);
    expect(html).toContain('bo');
    expect(html).toContain('Hello there.');
    expect(opts).toMatchObject({ eventId: '$e1', sender: '@bo:server', threadOf: null });
  });

  it('returns false and logs nothing when the send fails', async () => {
    expectConsoleError('[ErrorNotification] [network] Chat send failed: offline');
    expectConsoleError('[ErrorNotification] Original error: Error: offline');
    const ui = makeUi({ fails: true });
    expect(await sendPlainChatMessage(ui, 'Hello there.')).toBe(false);
    expect(ui._log).not.toHaveBeenCalled();
  });

  it('sends nothing for a blank body', async () => {
    const ui = makeUi();
    expect(await sendPlainChatMessage(ui, '   ')).toBe(false);
    expect(ui.state.sendRoomEvent).not.toHaveBeenCalled();
  });
});
