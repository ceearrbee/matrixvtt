// A failed chat send puts the typed text and draft back; a successful one clears them.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { sendChatMessage } from '../ui/chat-send.js';
import { sendChatInput, readDraft, writeDraft } from '../ui/chat-composer-helpers.js';
import { chatModeSignal, chatToneSignal, speakAsSignal, replyContextSignal } from '../state/ui-signals.js';

function makeUi(sendRoomEvent) {
  return {
    widgetManager: { userId: '@me:server' },
    state: { tokens: new Map(), sendRoomEvent },
    _findTokenForSender: () => null,
    _log: vi.fn(),
  };
}

describe('chat send failure keeps the text', () => {
  beforeEach(() => {
    document.body.innerHTML = '<textarea id="chat-input"></textarea>';
    chatModeSignal.value = 'say';
    chatToneSignal.value = null;
    speakAsSignal.value = '';
    replyContextSignal.value = null;
    sessionStorage.clear();
  });

  it('sendChatMessage reports false on failure and true on success', async () => {
    expectConsoleError('[ErrorNotification] [network] Chat send failed: 429');
    expectConsoleError('[ErrorNotification] Original error: Error: 429');
    const bad = makeUi(vi.fn().mockRejectedValue(new Error('429')));
    expect(await sendChatMessage(bad, 'hello')).toBe(false);
    const good = makeUi(vi.fn().mockResolvedValue({ event_id: '$e' }));
    expect(await sendChatMessage(good, 'hello')).toBe(true);
  });

  it('sendChatMessage leaves the input alone', async () => {
    expectConsoleError('[ErrorNotification] [network] Chat send failed: x');
    expectConsoleError('[ErrorNotification] Original error: Error: x');
    const input = /** @type {HTMLTextAreaElement} */ (document.getElementById('chat-input'));
    input.value = 'typed later';
    await sendChatMessage(makeUi(vi.fn().mockRejectedValue(new Error('x'))), 'hello');
    expect(input.value).toBe('typed later');
  });

  it('sendChatInput puts the text and draft back when the send fails', async () => {
    const input = /** @type {HTMLTextAreaElement} */ (document.getElementById('chat-input'));
    input.value = 'Attack!';
    writeDraft('!room', 'Attack!');
    await sendChatInput(input, '!room', async () => false);
    expect(input.value).toBe('Attack!');
    expect(readDraft('!room')).toBe('Attack!');
  });

  it('sendChatInput clears the text and draft when the send succeeds', async () => {
    const input = /** @type {HTMLTextAreaElement} */ (document.getElementById('chat-input'));
    input.value = 'Attack!';
    writeDraft('!room', 'Attack!');
    await sendChatInput(input, '!room', async () => true);
    expect(input.value).toBe('');
    expect(readDraft('!room')).toBe('');
  });

  it('sendChatInput keeps newer typing when a send fails', async () => {
    const input = /** @type {HTMLTextAreaElement} */ (document.getElementById('chat-input'));
    input.value = 'first';
    await sendChatInput(input, '!room', async () => {
      input.value = 'second';
      return false;
    });
    expect(input.value).toBe('second');
  });
});
