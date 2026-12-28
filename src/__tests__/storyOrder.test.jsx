/** The Story reads down: the newest message lies last, beside the message box. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, act, fireEvent } from '@testing-library/preact';
import { reactionsSignal } from '../state/signals.js';
import { bumpLogVersion, logVersionSignal } from '../state/ui-signals.js';
import { getChatMessages } from '../client/history-pager.js';
import { backfillRecentHistory, log } from '../ui/log-panel.js';
import { buildLogItems } from '../ui/log-grouping.js';
import { dayLabel } from '../ui/log-days.js';
import { LogPanel } from '../ui/LogPanel.jsx';

const MIN = 60_000;
const NOW = new Date(2026, 11, 26, 20, 0).getTime();
const msg = (id, extra = {}) => ({
  kind: 'chat', html: id, text: id, ts: '20:00', at: NOW, eventId: `$${id}`, sender: '@a:m', threadOf: null, ...extra,
});
const makeUi = (activityLog) => ({
  activityLog, _logSeeded: true, _logSearch: '', _logFilter: 'all', _seenLogEventIds: new Set(),
  widgetManager: { userId: '@me:m' }, state: { tokens: new Map(), characters: new Map(), pages: new Map(), handouts: new Map() },
});
const bodies = (c) => [...c.querySelectorAll('.log-body')].map((e) => e.textContent);
// The test DOM has no layout, so a scrolled feed is given its numbers.
function scrollTo(feed, top) {
  Object.defineProperties(feed, { scrollHeight: { value: 1000, configurable: true }, clientHeight: { value: 200, configurable: true } });
  feed.scrollTop = top;
  act(() => { feed.dispatchEvent(new Event('scroll')); });
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  logVersionSignal.value = 0;
  reactionsSignal.value = new Map();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('order', () => {
  it('puts history from the homeserver in one order, over two pages', async () => {
    const event = (n) => ({ event_id: `$${n}`, type: 'm.room.message', sender: '@a:m', origin_server_ts: NOW - (100 - n) * MIN, content: { msgtype: 'm.text', body: `m${n}` } });
    // The homeserver answers a backwards request newest first.
    const pages = [{ chunk: [event(4), event(3)], end: 'tok' }, { chunk: [event(2), event(1)], end: null }];
    const adapter = { _roomId: '!r', _matrixClient: { credentials: { userId: '@me:m' }, createMessagesRequest: async () => pages.shift() } };
    const ui = makeUi([]);
    ui.widgetManager.getApi = () => ({ getChatMessages: (n) => getChatMessages(adapter, n), get hasMoreChatHistory() { return adapter.hasMoreChatHistory; } });
    await backfillRecentHistory(ui);
    expect(ui.activityLog.map((e) => e.eventId)).toEqual(['$4', '$3', '$2', '$1']);
  });

  it('shows the oldest first, within a group too', () => {
    const { container } = render(h(LogPanel, { ui: makeUi([msg('three'), msg('two'), msg('one', { sender: '@b:m' })]) }));
    expect(bodies(container)).toEqual(['one', 'two', 'three']);
  });

  it('puts the earlier entries button above the feed', () => {
    const { container } = render(h(LogPanel, { ui: makeUi(Array.from({ length: 70 }, (_, i) => msg(`m${i}`, { sender: `@${i}:m` }))) }));
    const feed = container.querySelector('.log-panel__feed');
    expect(feed.firstElementChild.matches('[data-log-earlier]')).toBe(true);
    expect(bodies(container).at(-1)).toBe('m0');
  });

  it('breaks a group after five minutes', () => {
    const entries = [msg('late'), msg('early', { at: NOW - 6 * MIN, ts: '19:54' })];
    expect(buildLogItems(entries, 'all', '').items).toHaveLength(2);
  });

  it('shows the replies to any message of a group, under that message', () => {
    const { container } = render(h(LogPanel, { ui: makeUi([msg('reply', { threadOf: '$one' }), msg('two'), msg('one')]) }));
    expect(bodies(container)).toEqual(['one', 'reply', 'two']);
  });
});

describe('days', () => {
  it('names today, yesterday and older days', () => {
    expect(dayLabel(NOW, NOW)).toBe('Today');
    expect(dayLabel(NOW - 24 * 60 * MIN, NOW)).toBe('Yesterday');
    expect(dayLabel(NOW - 72 * 60 * MIN, NOW)).toMatch(/23/);
  });

  it('draws a line where the day changes, and none for a story of today', () => {
    const { container, unmount } = render(h(LogPanel, { ui: makeUi([msg('now'), msg('then', { at: NOW - 24 * 60 * MIN })]) }));
    expect([...container.querySelectorAll('.log-day')].map((e) => e.textContent)).toEqual(['Yesterday', 'Today']);
    unmount();
    expect(render(h(LogPanel, { ui: makeUi([msg('now')]) })).container.querySelector('.log-day')).toBeNull();
  });
});

describe('following new messages', () => {
  const arrive = (ui, entry) => act(() => { ui.activityLog.unshift(entry); bumpLogVersion(); });

  it('stays at the end, and stays put once scrolled up', () => {
    const ui = makeUi([msg('one')]);
    const { container, queryByText } = render(h(LogPanel, { ui }));
    const feed = container.querySelector('.log-panel__feed');
    scrollTo(feed, 800);
    arrive(ui, msg('two'));
    expect(feed.scrollTop).toBe(1000);
    scrollTo(feed, 300);
    arrive(ui, msg('three'));
    expect(feed.scrollTop).toBe(300);
    fireEvent.click(queryByText('New messages'));
    expect(feed.scrollTop).toBe(1000);
    expect(queryByText('New messages')).toBeNull();
  });

  it('goes to the end for your own message', () => {
    const ui = makeUi([msg('one')]);
    const { container } = render(h(LogPanel, { ui }));
    const feed = container.querySelector('.log-panel__feed');
    scrollTo(feed, 300);
    arrive(ui, msg('mine', { sender: '@me:m' }));
    expect(feed.scrollTop).toBe(1000);
  });
});

it('keeps the row on the page when more come in the same minute', () => {
  const ui = makeUi([]);
  log(ui, 'dice', 'first');
  const { container } = render(h(LogPanel, { ui }));
  const row = container.querySelector('.log-synth-row');
  act(() => { log(ui, 'dice', 'second'); });
  expect(container.querySelector('.log-synth-row')).toBe(row);
  expect(row.textContent).toContain('first');
});

describe('keyboard', () => {
  it('gives a message one Tab stop, and arrow keys reach the rest', () => {
    reactionsSignal.value = new Map([['$one', [{ key: '👍', count: 1, senders: ['@b:m'] }]]]);
    const { container } = render(h(LogPanel, { ui: makeUi([msg('one', { long: true })]) }));
    const trigger = container.querySelector('[data-log-actions-trigger]');
    act(() => { trigger.focus(); });
    const buttons = [...container.querySelectorAll('.log-msg button')];
    expect(buttons.length).toBeGreaterThan(7);
    expect(buttons.filter((b) => b.tabIndex === 0)).toEqual([trigger]);
    fireEvent.keyDown(trigger, { key: 'ArrowRight' });
    expect(document.activeElement.getAttribute('aria-label')).toBe('React with 👍');
    fireEvent.keyDown(document.activeElement, { key: 'Home' });
    expect(document.activeElement).toBe(buttons[0]);
  });
});
