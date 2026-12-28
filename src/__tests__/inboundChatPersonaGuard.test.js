import { describe, it, expect, vi } from 'vitest';
import { logInboundChat } from '../ui/inbound-chat.js';
import { loadMoreHistory } from '../ui/log-panel.js';

describe('Persona Spoofing Prevention', () => {
  it('rejects unowned speakAsTokenId in live inbound chat and suppresses remote speech bubbles', () => {
    const ui = {
      widgetManager: { userId: '@victim:hs' },
      state: {
        isGM: () => false,
        powerLevels: { users_default: 0 },
        tokens: new Map([
          ['t-dragon', { id: 't-dragon', name: 'Ancient Dragon', owner_user_id: '@gm:hs' }],
        ]),
        characters: new Map(),
        roomMembers: [{ userId: '@attacker:hs', displayname: 'Attacker' }],
      },
      _findTokenForSender: () => null,
      _log: vi.fn(),
      mapRenderer: { showSpeechBubble: vi.fn() },
    };

    logInboundChat(ui, {
      sender: '@attacker:hs',
      body: 'I yield!',
      speakAsTokenId: 't-dragon',
      historical: false,
    });

    expect(ui._log).toHaveBeenCalled();
    const logHtml = ui._log.mock.calls[0][1];
    expect(logHtml).toContain('<b>Attacker</b>');
    expect(logHtml).not.toContain('Ancient Dragon');
    expect(ui.mapRenderer.showSpeechBubble).not.toHaveBeenCalled();
  });

  it('allows rightful token owner to speak as their token', () => {
    const ui = {
      widgetManager: { userId: '@gm:hs' },
      state: {
        isGM: () => false,
        powerLevels: { users_default: 0 },
        widgetManager: { userId: '@gm:hs' },
        tokens: new Map([
          ['t-hero', { id: 't-hero', name: 'Heroic Knight', owner_user_id: '@alice:hs' }],
        ]),
        characters: new Map(),
        roomMembers: [{ userId: '@alice:hs', displayname: 'Alice' }],
      },
      _findTokenForSender: () => null,
      _log: vi.fn(),
      mapRenderer: { showSpeechBubble: vi.fn() },
    };

    logInboundChat(ui, {
      sender: '@alice:hs',
      body: 'Stand fast!',
      speakAsTokenId: 't-hero',
      historical: false,
    });

    const logHtml = ui._log.mock.calls[0][1];
    expect(logHtml).toContain('<b>Heroic Knight</b>');
    expect(ui.mapRenderer.showSpeechBubble).toHaveBeenCalledWith('t-hero', 'Stand fast!');
  });

  it.each([[false, 0], [true, 1]])('opens a bubble over a monster in fog for the GM alone (GM: %s)', (isGM, times) => {
    const ui = {
      widgetManager: { userId: isGM ? '@gm:hs' : '@alice:hs' },
      state: {
        isGM: () => isGM,
        powerLevels: { users: { '@gm:hs': 100, ...(isGM ? {} : { '@alice:hs': 0 }) } },
        widgetManager: { userId: isGM ? '@gm:hs' : '@alice:hs' },
        tokens: new Map([['t-boss', { id: 't-boss', name: 'War Boss', owner_user_id: '@gm:hs', map_id: 'm-fog', col: 3, row: 3 }]]),
        characters: new Map(),
        roomMembers: [],
      },
      _findTokenForSender: () => null,
      _log: vi.fn(),
      mapRenderer: { showSpeechBubble: vi.fn() },
    };
    logInboundChat(ui, { sender: '@gm:hs', body: 'Halt!', speakAsTokenId: 't-boss', historical: false });
    expect(ui._log).toHaveBeenCalled();
    expect(ui.mapRenderer.showSpeechBubble).toHaveBeenCalledTimes(times);
  });

  it('rejects unowned speakAsTokenId in historical log replay', async () => {
    const ui = {
      activityLog: [],
      _seenLogEventIds: new Set(),
      _logLoadingHistory: false,
      state: {
        isGM: () => false,
        powerLevels: { users_default: 0 },
        tokens: new Map([
          ['t-boss', { id: 't-boss', name: 'Final Boss', owner_user_id: '@gm:hs' }],
        ]),
        characters: new Map(),
      },
      widgetManager: {
        getApi: () => ({
          getMessages: vi.fn().mockResolvedValue({
            chunk: [{
              type: 'm.room.message',
              event_id: '$m1',
              sender: '@attacker:hs',
              origin_server_ts: 1700000000000,
              content: {
                msgtype: 'm.text',
                body: 'Surrender!',
                'com.vtt.speak_as_token': 't-boss',
              },
            }],
          }),
          hasMoreHistory: true,
        }),
      },
      _findTokenForSender: () => null,
    };

    await loadMoreHistory(ui);
    expect(ui.activityLog.length).toBe(1);
    const entryHtml = ui.activityLog[0].html;
    expect(entryHtml).toContain('<b>attacker</b>');
    expect(entryHtml).not.toContain('Final Boss');
  });
});

describe('Persona check on a GM client', () => {
  it('does not treat a player speak-as on an unowned token as a persona', () => {
    const ui = {
      widgetManager: { userId: '@gm:hs' },
      state: {
        isGM: () => true,
        powerLevels: { users: { '@gm:hs': 100 }, users_default: 0 },
        tokens: new Map([
          ['t-dragon', { id: 't-dragon', name: 'Ancient Dragon', owner_user_id: '@gm:hs' }],
        ]),
        characters: new Map(),
        roomMembers: [{ userId: '@attacker:hs', displayname: 'Attacker' }],
      },
      _findTokenForSender: () => null,
      _log: vi.fn(),
      mapRenderer: { showSpeechBubble: vi.fn() },
    };

    logInboundChat(ui, {
      sender: '@attacker:hs',
      body: 'I yield!',
      speakAsTokenId: 't-dragon',
      historical: false,
    });

    const logHtml = ui._log.mock.calls[0][1];
    expect(logHtml).toContain('<b>Attacker</b>');
    expect(logHtml).not.toContain('Ancient Dragon');
    expect(ui.mapRenderer.showSpeechBubble).not.toHaveBeenCalled();
  });
});
