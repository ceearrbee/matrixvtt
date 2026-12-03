import { describe, it, expect, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { log } from '../ui/log-panel.js';
import { entryMatchesFilter } from '../ui/log-grouping.js';
import { LogControls } from '../ui/LogControls.jsx';
import { buildGlobalMenuItems } from '../ui/global-menu-items.js';
import { LOG_KINDS } from '../utils/constants.js';

afterEach(cleanup);

describe('out-of-character talk lives in the log', () => {
  it('a logged entry keeps its msgtype', () => {
    const ui = { activityLog: [], _seenLogEventIds: new Set() };
    log(ui, LOG_KINDS.CHAT, 'brb', { msgtype: 'm.notice' });
    expect(ui.activityLog[0].msgtype).toBe('m.notice');
  });

  it('the OOC filter matches notices only', () => {
    expect(entryMatchesFilter({ kind: LOG_KINDS.CHAT, msgtype: 'm.notice' }, 'ooc')).toBe(true);
    expect(entryMatchesFilter({ kind: LOG_KINDS.CHAT, msgtype: 'm.text' }, 'ooc')).toBe(false);
  });

  it('the log filters offer Out of character', () => {
    const { container, getByText } = render(h(LogControls, {
      search: '', filter: 'all', onSearchChange() {}, onFilterChange() {},
      onLoadMore() {}, canLoadMore: false, loading: false,
    }));
    fireEvent.click(container.querySelector('.log-controls__trigger'));
    expect(getByText('Out of character')).toBeTruthy();
  });

  it('the menu has no separate browse or OOC panels', () => {
    const keys = buildGlobalMenuItems({ state: { isGM: () => false }, widgetManager: {} }, { isGM: false, canLeave: false }).map((i) => i.key);
    expect(keys).not.toContain('browse');
    expect(keys).not.toContain('ooc');
  });
});
