import { describe, it, expect, vi, beforeEach } from 'vitest';
import { sendChatMessage } from '../ui/chat-send.js';
import {
  speakAsSignal, chatModeSignal, chatToneSignal, replyContextSignal, activeSceneSignal,
} from '../state/ui-signals.js';

function makeUi() {
  const sendRoomEvent = vi.fn().mockResolvedValue({ event_id: '$mine' });
  return {
    widgetManager: { userId: '@me:server' },
    state: { tokens: new Map(), isGM: () => true, sendRoomEvent },
    _findTokenForSender: () => null,
    _log: vi.fn(),
  };
}

function lastLogOpts(ui) {
  const calls = ui._log.mock.calls;
  return calls[calls.length - 1][2];
}

describe('sendChatMessage thread echo', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    speakAsSignal.value = '';
    chatModeSignal.value = 'say';
    chatToneSignal.value = null;
    replyContextSignal.value = null;
    activeSceneSignal.value = null;
  });

  it('a reply echoes into its thread', async () => {
    const ui = makeUi();
    replyContextSignal.value = { rootEventId: '$root' };
    await sendChatMessage(ui, 'On it.');
    expect(lastLogOpts(ui).threadOf).toBe('$root');
  });

  it('a scene post echoes into the scene thread', async () => {
    const ui = makeUi();
    activeSceneSignal.value = { eventId: '$scene' };
    await sendChatMessage(ui, 'The door creaks.');
    expect(lastLogOpts(ui).threadOf).toBe('$scene');
  });

  it('a top-level post has no thread', async () => {
    const ui = makeUi();
    await sendChatMessage(ui, 'Hello.');
    expect(lastLogOpts(ui).threadOf).toBeNull();
  });

  it('a long post is marked long', async () => {
    const ui = makeUi();
    await sendChatMessage(ui, 'word '.repeat(400));
    expect(lastLogOpts(ui).long).toBe(true);
  });

  it('a whisper sent while replying stays out of the thread', async () => {
    const ui = makeUi();
    replyContextSignal.value = { rootEventId: '$root' };
    await sendChatMessage(ui, '/w @ally:server psst');
    const [, content] = ui.state.sendRoomEvent.mock.calls[0];
    expect(content['m.relates_to']).toBeUndefined();
    expect(lastLogOpts(ui).threadOf).toBeNull();
  });
});
