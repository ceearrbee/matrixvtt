import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import { logInboundChat } from '../ui/inbound-chat.js';
import { LogPanel } from '../ui/LogPanel.jsx';

const MEMBERS = [
  { userId: '@aria:m', displayname: 'Aria Vance' },
  { userId: '@kael:m', displayname: 'Kael' },
];

function chatUi() {
  return {
    widgetManager: { userId: '@kael:m' },
    state: { isGM: () => false, widgetManager: { userId: '@kael:m' }, tokens: new Map(), roomMembers: MEMBERS },
    _findTokenForSender: () => null,
    _log: vi.fn(),
  };
}

afterEach(() => { cleanup(); });

describe('chat names a member by their room display name', () => {
  it('a say line from a member without a token uses the display name', () => {
    const ui = chatUi();
    logInboundChat(ui, { sender: '@aria:m', body: 'hello', historical: true });
    expect(ui._log.mock.calls[0][1]).toContain('<b>Aria Vance</b>');
  });

  it('an aside names its target by display name', () => {
    const ui = chatUi();
    logInboundChat(ui, { sender: '@aria:m', body: 'psst', whisperTo: '@kael:m', historical: true });
    expect(ui._log.mock.calls[0][1]).toContain('aside to <b>Kael</b>');
  });

  it('rejects spoofed speakAsTokenId from an unowned token and falls back to display name', () => {
    const ui = chatUi();
    ui.state.tokens.set('t-dragon', { id: 't-dragon', name: 'Ancient Dragon', owner_user_id: '@gm:m' });
    ui.mapRenderer = { showSpeechBubble: vi.fn() };
    logInboundChat(ui, {
      sender: '@aria:m',
      body: 'I yield!',
      speakAsTokenId: 't-dragon',
      historical: false,
    });
    expect(ui._log.mock.calls[0][1]).toContain('<b>Aria Vance</b>');
    expect(ui._log.mock.calls[0][1]).not.toContain('Ancient Dragon');
    expect(ui.mapRenderer.showSpeechBubble).not.toHaveBeenCalledWith('t-dragon', expect.anything());
  });

  it('allows speakAsTokenId when sender owns the token', () => {
    const ui = chatUi();
    ui.state.tokens.set('t-aria', { id: 't-aria', name: 'Aria Ranger', owner_user_id: '@aria:m' });
    ui.mapRenderer = { showSpeechBubble: vi.fn() };
    logInboundChat(ui, {
      sender: '@aria:m',
      body: 'Ready my bow',
      speakAsTokenId: 't-aria',
      historical: false,
    });
    expect(ui._log.mock.calls[0][1]).toContain('<b>Aria Ranger</b>');
    expect(ui.mapRenderer.showSpeechBubble).toHaveBeenCalledWith('t-aria', 'Ready my bow');
  });

  it('the log panel group header uses the display name', () => {
    const ui = /** @type {any} */ ({
      activityLog: [{
        kind: 'chat', html: 'hello', text: 'hello', ts: '14:00', eventId: 'e1',
        sender: '@aria:m', threadOf: null, isSceneRoot: false, sceneTitle: null, long: false,
      }],
      _logSearch: '', _logFilter: 'all',
      widgetManager: { userId: '@kael:m', getApi: () => null },
      state: { roomMembers: MEMBERS, sendRoomEvent: async () => {} },
    });
    const { container } = render(h(LogPanel, { ui }));
    expect(container.querySelector('.log-group__name')?.textContent).toBe('Aria Vance');
  });
});
