import { describe, it, expect, afterEach } from 'vitest';
import { render, h } from 'preact';
import { entryMatchesFilter } from '../ui/log-grouping.js';
import { LogPanel } from '../ui/LogPanel.jsx';
import { LOG_KINDS } from '../utils/constants.js';

const EMOJI = /\p{Extended_Pictographic}/u;

describe('log entries are keyed by kind', () => {
  it('filters match on kind', () => {
    expect(entryMatchesFilter({ kind: LOG_KINDS.CHAT }, 'chat')).toBe(true);
    expect(entryMatchesFilter({ kind: LOG_KINDS.DICE }, 'chat')).toBe(false);
    expect(entryMatchesFilter({ kind: LOG_KINDS.DICE }, 'dice')).toBe(true);
    expect(entryMatchesFilter({ kind: LOG_KINDS.COMBAT }, 'combat')).toBe(true);
    expect(entryMatchesFilter({ kind: LOG_KINDS.MAP }, 'map')).toBe(true);
    expect(entryMatchesFilter({ kind: LOG_KINDS.NOTE }, 'all')).toBe(true);
  });
});

describe('system rows in the log', () => {
  let host;
  afterEach(() => {
    render(null, host);
    host.remove();
  });

  it('draw an icon, not an emoji', () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const ui = {
      activityLog: [{ kind: LOG_KINDS.DICE, text: '1d20 12', html: '1d20 <b>12</b>', ts: '12:00', eventId: null }],
      state: { isGM: () => true },
      widgetManager: { userId: '@me:hs' },
      _logSearch: '',
      _logFilter: 'all',
    };
    render(h(LogPanel, { ui }), host);
    const icon = host.querySelector('.log-synth-row .log-icon');
    expect(icon.querySelector('svg')).not.toBeNull();
    expect(icon.textContent).not.toMatch(EMOJI);
  });
});
