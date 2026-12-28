/**
 * Anyone can pause the game, and the app never says who did. The sender is
 * read only to check that a resume comes from the GM.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, screen, fireEvent, cleanup } from '@testing-library/preact';
import { logInboundChat } from '../ui/inbound-chat.js';
import { loadMoreHistory, log } from '../ui/log-panel.js';
import { sendPause } from '../ui/pause.js';
import { PauseStrip } from '../ui/PauseStrip.jsx';
import { GlobalMenu } from '../ui/GlobalMenu.jsx';
import { handleTimelineEvent } from '../chat/timeline-intake.js';
import { pauseSignal, resetPauseSignal } from '../state/ui-signals.js';
import { notificationHistorySignal } from '../state/notification-history.js';
import { ACTION_TYPES, EVENT_TYPES, VTT_ACTION_FIELD, VTT_EVENTS } from '../utils/constants.js';

const GM = '@gm:hs';
const PLAYER = '@pat:hs';

const action = (type) => ({ v: 1, type, action_id: `a-${type}` });
const event = (type, sender, ts, id = `$${type}-${ts}`) => ({
  type: EVENT_TYPES.ACTION_EVENT, event_id: id, sender, origin_server_ts: ts,
  content: { msgtype: 'm.text', body: 'x', [VTT_ACTION_FIELD]: action(type) },
});

function makeUi({ isGM = false, history = [], sent = true } = {}) {
  const ui = /** @type {any} */ ({
    activityLog: [], _seenLogEventIds: new Set(),
    chat: { _send: vi.fn().mockResolvedValue(sent) },
    state: {
      isGM: () => isGM, powerLevels: { users: { [GM]: 100 }, users_default: 0 },
      tokens: new Map([['t-pat', { id: 't-pat', name: 'Mara', owner_user_id: PLAYER }]]), characters: new Map(),
      roomMembers: [{ userId: PLAYER, displayname: 'Pat Smith' }],
    },
    widgetManager: {
      userId: GM,
      getApi: () => ({ getMessages: async () => ({ chunk: history }), hasMoreHistory: true }),
    },
    _findTokenForSender: () => 't-pat',
    mapRenderer: { showSpeechBubble: vi.fn(), showActionFloat: vi.fn() },
  });
  ui._log = (kind, html, opts) => log(ui, kind, html, opts);
  return ui;
}

const live = (ui, type, sender, extra = {}) => logInboundChat(ui, {
  sender, body: `${sender} says hi`, vttAction: action(type), eventId: `$${type}-${Math.random()}`, ts: 1, ...extra,
});
const paused = () => pauseSignal.value.paused;

beforeEach(() => {
  resetPauseSignal();
  notificationHistorySignal.value = [];
  vi.stubGlobal('requestAnimationFrame', (run) => run());
  document.body.innerHTML = '<div id="vtt-sr-announcements"></div><div id="vtt-sr-critical"></div>';
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('who may pause and resume', () => {
  it('takes a pause from a player and a resume from the GM only', () => {
    const ui = makeUi();
    live(ui, ACTION_TYPES.PAUSE, PLAYER);
    expect(paused()).toBe(true);
    live(ui, ACTION_TYPES.RESUME, PLAYER);
    expect(paused()).toBe(true);
    expect(ui.activityLog).toHaveLength(1);
    live(ui, ACTION_TYPES.RESUME, GM);
    expect(paused()).toBe(false);
  });

  it('shows one row for two presses', () => {
    const ui = makeUi();
    live(ui, ACTION_TYPES.PAUSE, PLAYER);
    live(ui, ACTION_TYPES.PAUSE, GM);
    expect(ui.activityLog).toHaveLength(1);
  });
});

describe('the sender stays out of the app', () => {
  const NAMES = /pat|mara|smith|hs/i;

  it('live: row, spoken text, bubble and notifications', () => {
    const ui = makeUi();
    live(ui, ACTION_TYPES.PAUSE, PLAYER);
    expect(ui.activityLog[0].text).toBe('The game is paused.');
    expect(JSON.stringify(ui.activityLog)).not.toMatch(NAMES);
    expect(document.getElementById('vtt-sr-critical').textContent).toBe('The game is paused.');
    expect(document.getElementById('vtt-sr-announcements').textContent).toBe('');
    expect(ui.mapRenderer.showSpeechBubble).not.toHaveBeenCalled();
    expect(notificationHistorySignal.value).toEqual([]);
  });

  it('from loaded history', async () => {
    const ui = makeUi({ history: [event(ACTION_TYPES.PAUSE, PLAYER, 5)] });
    await loadMoreHistory(ui);
    expect(paused()).toBe(true);
    expect(ui.activityLog[0].text).toBe('The game is paused.');
    expect(JSON.stringify(ui.activityLog)).not.toMatch(NAMES);
    expect(document.getElementById('vtt-sr-critical').textContent).toBe('');
  });
});

describe('the latest event decides', () => {
  it('within a page, across pages, and against a live one', async () => {
    const ui = makeUi({ history: [event(ACTION_TYPES.PAUSE, PLAYER, 5), event(ACTION_TYPES.RESUME, GM, 9)] });
    await loadMoreHistory(ui);
    expect(paused()).toBe(false);
    logInboundChat(ui, { sender: PLAYER, body: '', vttAction: action(ACTION_TYPES.PAUSE), eventId: '$old', ts: 7, historical: true });
    expect(paused()).toBe(false);
    live(ui, ACTION_TYPES.PAUSE, PLAYER);
    logInboundChat(ui, { sender: GM, body: '', vttAction: action(ACTION_TYPES.RESUME), eventId: '$old2', ts: 99, historical: true });
    expect(paused()).toBe(true);
  });

  it('passes the server time on, and skips the own unsent echo', async () => {
    const seen = vi.fn();
    window.addEventListener(VTT_EVENTS.CHAT_MESSAGE, seen);
    const chat = { clientManager: { userId: PLAYER }, state: {} };
    await handleTimelineEvent(chat, { ...event(ACTION_TYPES.PAUSE, PLAYER, 5), local_echo: true });
    expect(seen).not.toHaveBeenCalled();
    await handleTimelineEvent(chat, event(ACTION_TYPES.PAUSE, PLAYER, 5));
    expect(seen.mock.calls[0][0].detail.ts).toBe(5);
    window.removeEventListener(VTT_EVENTS.CHAT_MESSAGE, seen);
  });
});

describe('sending', () => {
  it('goes out as an action event with no name in it', async () => {
    const ui = makeUi();
    await sendPause(ui, ACTION_TYPES.PAUSE);
    const [body, extra, type] = ui.chat._send.mock.calls[0];
    expect(type).toBe(EVENT_TYPES.ACTION_EVENT);
    expect(body).toBe('The game is paused.');
    expect(Object.keys(extra[VTT_ACTION_FIELD]).sort()).toEqual(['action_id', 'type', 'v']);
    expect(paused()).toBe(true);
  });

  it('does not claim a pause that nobody received', async () => {
    await sendPause(makeUi({ sent: false }), ACTION_TYPES.PAUSE);
    expect(paused()).toBe(false);
  });
});

describe('controls', () => {
  it('the menu pauses with one press and says what others can find out', () => {
    const ui = makeUi();
    render(h(GlobalMenu, { ui }));
    const button = screen.getByRole('menuitem', { name: 'Pause the game' });
    expect(document.getElementById(button.getAttribute('aria-describedby')).textContent)
      .toBe("Everyone sees that someone paused. The app shows no name, but the room's raw history keeps who sent it.");
    fireEvent.click(button);
    expect(ui.chat._send).toHaveBeenCalledOnce();
  });

  it('the strip has Resume for the GM alone', () => {
    const { container, rerender } = render(h(PauseStrip, { ui: makeUi({ isGM: true }) }));
    expect(container.innerHTML).toBe('');
    pauseSignal.value = { paused: true, at: 1 };
    const gm = makeUi({ isGM: true });
    rerender(h(PauseStrip, { ui: gm }));
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(gm.chat._send.mock.calls[0][1][VTT_ACTION_FIELD].type).toBe(ACTION_TYPES.RESUME);
    rerender(h(PauseStrip, { ui: makeUi() }));
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.textContent).toContain('The game is paused');
  });
});
