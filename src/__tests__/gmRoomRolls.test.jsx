/**
 * Rolls sent to a private GM room: the player picks "GM only, private
 * room", the roll goes to a room shared only with the GMs, and the GM's
 * client reads that room's rolls into the campaign log. Standalone only;
 * the widget cannot create rooms.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import { getGmUserIds } from '../state/reader.js';
import { ClientManager } from '../client/ClientManager.js';
import { WidgetManager } from '../widget/WidgetManager.js';
import { MatrixApiAdapter } from '../client/MatrixApiAdapter.js';
import { GM_ROOM_FOR } from '../client/gm-room.js';
import { postDiceRollToChat } from '../chat/announcements.js';
import { ChatIntegrator } from '../chat-integrator.js';
import { handleDiceRollResult } from '../ui/state-updater.js';
import { gmOnlyTag } from '../ui/chat-helpers.js';
import { ROLL_VISIBILITY_MODES } from '../ui/roll-visibility.js';
import { ExtraRolls } from '../ui/composer/dice-controls.jsx';
import { EVENT_TYPES } from '../utils/constants.js';

const roll = { expression: '1d20', results: [12], modifiers: 0, total: 12, label: '' };

afterEach(() => cleanup());

describe('getGmUserIds', () => {
  it('lists the other users at GM power', () => {
    const sm = {
      widgetManager: { userId: '@gm:x' },
      powerLevels: { users: { '@gm:x': 100, '@co-gm:x': 50, '@ann:x': 0 } },
    };
    expect(getGmUserIds(sm)).toEqual(['@co-gm:x']);
  });

  it('returns nothing before power levels arrive', () => {
    expect(getGmUserIds({ widgetManager: { userId: '@ann:x' } })).toEqual([]);
  });
});

describe('room managers', () => {
  it('standalone can use a GM room and sends into it', async () => {
    const cm = Object.create(ClientManager.prototype);
    cm.roomId = '!campaign:x';
    cm.userId = '@ann:x';
    const room = {
      roomId: '!gm:x',
      getMyMembership: () => 'join',
      currentState: {
        getStateEvents: () => ({ getContent: () => ({ [GM_ROOM_FOR]: '!campaign:x' }), getSender: () => '@ann:x' }),
      },
      getMember: () => ({ membership: 'join' }),
    };
    cm._client = {
      sdk: { getRooms: () => [room], getRoom: () => ({ name: 'Tomb', getMember: () => ({ membership: 'join' }) }), invite: vi.fn() },
      createRoom: vi.fn(),
      sendVTTEvent: vi.fn().mockResolvedValue({ event_id: '$e' }),
    };
    expect(cm.canUseGmRoom()).toBe(true);
    await cm.sendGmRoomEvent(EVENT_TYPES.ROOM_MESSAGE, { body: 'hi' }, ['@gm:x']);
    expect(cm._client.sendVTTEvent).toHaveBeenCalledWith('!gm:x', EVENT_TYPES.ROOM_MESSAGE, null, { body: 'hi' });
  });

  it('the widget cannot use a GM room and says why', async () => {
    const wm = Object.create(WidgetManager.prototype);
    expect(wm.canUseGmRoom()).toBe(false);
    await expect(wm.sendGmRoomEvent(EVENT_TYPES.ROOM_MESSAGE, {}, ['@gm:x'])).rejects.toThrow(/standalone/i);
  });
});

describe('postDiceRollToChat to the GM room', () => {
  it('sends a private-room roll through the GM room, not the campaign room', async () => {
    const chat = {
      state: {},
      clientManager: { userId: '@ann:x' },
      _send: vi.fn(),
      _sendToGmRoom: vi.fn().mockResolvedValue(undefined),
    };
    await postDiceRollToChat(chat, { ...roll, visibility: 'gm-room' });
    expect(chat._send).not.toHaveBeenCalled();
    expect(chat._sendToGmRoom).toHaveBeenCalledWith(
      expect.stringContaining('rolled 1d20'),
      { vtt_visibility: 'gm', vtt_gm_room: true, vtt_action: expect.objectContaining({ type: 'roll' }) },
    );
  });

  it('the integrator sends the message through the state manager', async () => {
    const chat = Object.create(ChatIntegrator.prototype);
    chat.state = { sendGmRoomEvent: vi.fn().mockResolvedValue(undefined) };
    await chat._sendToGmRoom('rolled', { vtt_gm_room: true });
    expect(chat.state.sendGmRoomEvent).toHaveBeenCalledWith(
      EVENT_TYPES.ROOM_MESSAGE,
      expect.objectContaining({ msgtype: 'm.text', body: 'rolled', vtt_gm_room: true }),
    );
  });

  it('marks the roll in the roller\'s own log', async () => {
    const ui = {
      updateDiceResult: vi.fn(), _log: vi.fn(), _toast: vi.fn(),
      chat: { postDiceRollToChat: vi.fn().mockResolvedValue(undefined) },
    };
    await handleDiceRollResult(ui, { detail: { ...roll, visibility: 'gm-room' } });
    expect(ui._log.mock.calls[0][1]).toContain('GM only, private room');
    expect(ui.chat.postDiceRollToChat).toHaveBeenCalledOnce();
  });
});

describe('gmOnlyTag for a private-room roll', () => {
  it('names the private room', () => {
    expect(gmOnlyTag({ vtt_visibility: 'gm', vtt_gm_room: true })).toContain('[GM only, private room]');
  });
});

describe('MatrixApiAdapter and linked GM rooms', () => {
  function makeAdapter() {
    const campaign = { getMember: () => ({ membership: 'join' }) };
    const sdk = { on: vi.fn(), off: vi.fn(), getRoom: vi.fn(() => campaign), joinRoom: vi.fn().mockResolvedValue({}) };
    const adapter = new MatrixApiAdapter({ sdk }, '!campaign:x');
    const handler = (name) => sdk.on.mock.calls.find((c) => c[0] === name)[1];
    return { sdk, adapter, handler };
  }

  function linkedRoom(membership = 'join') {
    return {
      roomId: '!gm:x',
      getMyMembership: () => membership,
      currentState: {
        getStateEvents: () => ({ getContent: () => ({ [GM_ROOM_FOR]: '!campaign:x' }), getSender: () => '@ann:x' }),
      },
    };
  }

  it('forwards a chat message from a linked GM room to the log', () => {
    const { handler } = makeAdapter();
    const spy = vi.spyOn(window, 'dispatchEvent');
    const event = {
      isState: () => false,
      getType: () => 'm.room.message',
      getStateKey: () => undefined,
      getContent: () => ({ body: 'rolled', vtt_gm_room: true }),
      getSender: () => '@ann:x',
      getId: () => '$roll',
      getTs: () => 1,
      getRoomId: () => '!gm:x',
    };
    handler('Room.timeline')(event, linkedRoom(), false);
    const sent = spy.mock.calls.map((c) => c[0]).find((e) => e.type === 'matrix:timeline-event');
    expect(sent.detail).toMatchObject({ event_id: '$roll', room_id: '!gm:x' });
    spy.mockRestore();
  });

  it('joins an invite to a linked GM room and stops listening on teardown', () => {
    const { sdk, adapter, handler } = makeAdapter();
    handler('Room.myMembership')(linkedRoom('invite'), 'invite');
    expect(sdk.joinRoom).toHaveBeenCalledWith('!gm:x');
    adapter.stopSync();
    expect(sdk.off).toHaveBeenCalledWith('Room.myMembership', expect.any(Function));
  });
});

describe('roll visibility picker', () => {
  it('offers the private GM room', () => {
    expect(ROLL_VISIBILITY_MODES.map((m) => m.id)).toContain('gm-room');
  });

  it('disables the private GM room when the client cannot create rooms', () => {
    const ui = { state: { settings: {} }, widgetManager: { canUseGmRoom: () => false } };
    const { container } = render(h('div', {}, ExtraRolls({ ui })));
    const option = container.querySelector('#roll-visibility-select option[value="gm-room"]');
    expect(option.disabled).toBe(true);
  });

  it('enables it in standalone mode', () => {
    const ui = { state: { settings: {} }, widgetManager: { canUseGmRoom: () => true } };
    const { container } = render(h('div', {}, ExtraRolls({ ui })));
    const option = container.querySelector('#roll-visibility-select option[value="gm-room"]');
    expect(option.disabled).toBe(false);
  });
});
