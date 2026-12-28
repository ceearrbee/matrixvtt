/**
 * LogSpotlight pins the newest combat result above the feed. It reuses the
 * result card at a larger size, lets any viewer dismiss it, and renders nothing
 * when there is no card or the card cannot be worded.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { act } from 'preact/test-utils';
import { LogSpotlight } from '../ui/LogSpotlight.jsx';
import { LogPanel } from '../ui/LogPanel.jsx';
import { mergeActionCards } from '../ui/log-action-cards.js';
import { latestActionSignal, logVersionSignal, replyContextSignal } from '../state/ui-signals.js';
import { reactionsSignal } from '../state/signals.js';

const TOKENS = [
  ['ireena', { name: 'Ireena' }],
  ['zombie', { name: 'Zombie' }],
];

function mkUi({ isGM = true, tokens = TOKENS, entries = [] } = {}) {
  return /** @type {any} */ ({
    activityLog: entries,
    _logSearch: '', _logFilter: 'all',
    widgetManager: { userId: '@me:m', getApi: () => null },
    state: {
      isGM: () => isGM,
      tokens: new Map(tokens),
      characters: new Map(),
      settings: { systemConfig: { combat: {} } },
    },
  });
}

function cardOf(extra = {}) {
  const entry = {
    kind: 'chat', html: 'x', text: 'x', ts: '10:00', eventId: '$a', sender: '@gm:m',
    action: {
      v: 1, type: 'attack', action_id: 'a1', actor_token_id: 'ireena', target_token_id: 'zombie',
      roll: { total: 17 }, outcome: 'hit', delta: -8, hp: { after: 14, max: 22 }, ...extra,
    },
  };
  return mergeActionCards([{ kind: 'action', entry }])[0];
}

beforeEach(() => {
  latestActionSignal.value = null;
  logVersionSignal.value = 0;
  replyContextSignal.value = null;
  reactionsSignal.value = new Map();
  localStorage.clear();
});
afterEach(cleanup);

describe('LogSpotlight', () => {
  it('renders nothing while the signal is empty', () => {
    const { container } = render(h(LogSpotlight, { ui: mkUi() }));
    expect(container.querySelector('.log-spotlight')).toBeNull();
  });

  it('words the card with the result card', () => {
    latestActionSignal.value = cardOf();
    const { container } = render(h(LogSpotlight, { ui: mkUi() }));
    const card = container.querySelector('.log-spotlight .log-result-card');
    expect(card?.textContent).toContain('Ireena attacks Zombie');
    expect(card?.textContent).toContain('17, hit, 8 damage');
  });

  it('is a labelled group with no live role, so screen readers are not told twice', () => {
    latestActionSignal.value = cardOf();
    const { container } = render(h(LogSpotlight, { ui: mkUi() }));
    const box = container.querySelector('.log-spotlight');
    expect(box?.getAttribute('role')).toBe('group');
    expect(box?.getAttribute('aria-label')).toBe('Latest action');
    expect(box?.hasAttribute('aria-live')).toBe(false);
  });

  it('renders nothing when a token name is gone', () => {
    latestActionSignal.value = cardOf();
    const { container } = render(h(LogSpotlight, { ui: mkUi({ tokens: [['ireena', { name: 'Ireena' }]] }) }));
    expect(container.querySelector('.log-spotlight')).toBeNull();
  });

  it('shows a new card when the signal changes', () => {
    const { container } = render(h(LogSpotlight, { ui: mkUi() }));
    expect(container.querySelector('.log-spotlight')).toBeNull();
    act(() => { latestActionSignal.value = cardOf(); });
    expect(container.querySelector('.log-spotlight')).not.toBeNull();
    act(() => { latestActionSignal.value = null; });
    expect(container.querySelector('.log-spotlight')).toBeNull();
  });

  describe('dismiss', () => {
    it.each([['the GM', true], ['a player', false]])('gives %s a labelled button', (_who, isGM) => {
      latestActionSignal.value = cardOf();
      const { getByRole } = render(h(LogSpotlight, { ui: mkUi({ isGM }) }));
      const button = getByRole('button', { name: 'Dismiss latest action' });
      expect(button.tagName).toBe('BUTTON');
      expect(button.getAttribute('type')).toBe('button');
      expect(button.getAttribute('tabindex')).toBeNull();
    });

    it.each([['the GM', true], ['a player', false]])('clears the signal when %s clicks it', (_who, isGM) => {
      latestActionSignal.value = cardOf();
      const { getByRole, container } = render(h(LogSpotlight, { ui: mkUi({ isGM }) }));
      fireEvent.click(getByRole('button', { name: 'Dismiss latest action' }));
      expect(latestActionSignal.value).toBeNull();
      expect(container.querySelector('.log-spotlight')).toBeNull();
    });

    it('stays on this client: nothing is sent to the room', () => {
      latestActionSignal.value = cardOf();
      const ui = mkUi({ isGM: false });
      ui.state.sendRoomEvent = vi.fn();
      ui.chat = { _send: vi.fn() };
      const { getByRole } = render(h(LogSpotlight, { ui }));
      fireEvent.click(getByRole('button', { name: 'Dismiss latest action' }));
      expect(ui.state.sendRoomEvent).not.toHaveBeenCalled();
      expect(ui.chat._send).not.toHaveBeenCalled();
    });
  });
});

describe('LogSpotlight in the log panel', () => {
  it('sits under the feed, outside the scroll area', () => {
    latestActionSignal.value = cardOf();
    const { container } = render(h(LogPanel, { ui: mkUi() }));
    const panel = container.querySelector('.log-panel');
    const children = [...panel.children].map((c) => c.className.split(' ')[0]);
    expect(children.indexOf('log-spotlight')).toBeGreaterThan(-1);
    expect(children.indexOf('log-spotlight')).toBeGreaterThan(children.indexOf('log-panel__feed'));
    expect(container.querySelector('.log-panel__feed .log-spotlight')).toBeNull();
  });

  it('keeps the card in the feed too, so history stays complete', () => {
    const ui = mkUi();
    const card = cardOf();
    ui.activityLog.push(card.entries[0]);
    latestActionSignal.value = card;
    const { container } = render(h(LogPanel, { ui }));
    expect(container.querySelectorAll('.log-panel__feed .log-result-card')).toHaveLength(1);
  });

  it('moves focus to the feed after a dismiss so keyboard users keep their place', () => {
    latestActionSignal.value = cardOf();
    const { getByRole, container } = render(h(LogPanel, { ui: mkUi() }));
    const button = getByRole('button', { name: 'Dismiss latest action' });
    button.focus();
    fireEvent.click(button);
    expect(document.activeElement).toBe(container.querySelector('.log-panel__feed'));
  });

  it('shows nothing extra while the signal is empty', () => {
    const { container } = render(h(LogPanel, { ui: mkUi() }));
    expect(container.querySelector('.log-spotlight')).toBeNull();
  });
});
