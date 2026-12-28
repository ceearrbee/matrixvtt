import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ChatIntegrator } from '../chat-integrator.js';
import { VTT_ACTION_FIELD, VTT_EVENTS } from '../utils/constants.js';

let chat;
let state;

beforeEach(() => {
  localStorage.clear();
  state = { characters: new Map(), settings: {}, sendRoomEvent: vi.fn().mockResolvedValue(undefined) };
  chat = new ChatIntegrator({ userId: '@gm:s' }, state);
  chat.init();
});

afterEach(() => chat.destroy());

const announce = (message) =>
  window.dispatchEvent(new CustomEvent(VTT_EVENTS.ANNOUNCE, { detail: { message } }));

describe('an announcement raised away from the chat', () => {
  it('is posted to the room as a VTT announcement', async () => {
    announce('Aria must hold concentration.');
    await vi.waitFor(() => expect(state.sendRoomEvent).toHaveBeenCalled());
    const [, content] = state.sendRoomEvent.mock.calls[0];
    expect(content.msgtype).toBe('m.text');
    expect(content.body).toContain('Aria must hold concentration.');
  });

  it('carries the action it was raised with', async () => {
    const action = { v: 1, type: 'request', action_id: 'a' };
    window.dispatchEvent(new CustomEvent(VTT_EVENTS.ANNOUNCE, { detail: { message: 'Roll.', action } }));
    await vi.waitFor(() => expect(state.sendRoomEvent).toHaveBeenCalled());
    expect(state.sendRoomEvent.mock.calls[0][1][VTT_ACTION_FIELD]).toEqual(action);
  });

  it('stops reaching the room once the chat is destroyed', async () => {
    chat.destroy();
    announce('Too late.');
    await Promise.resolve();
    expect(state.sendRoomEvent).not.toHaveBeenCalled();
  });
});
