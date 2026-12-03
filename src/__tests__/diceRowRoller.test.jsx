import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import { SynthRow } from '../ui/LogRows.jsx';
import { handleDiceRollResult } from '../ui/state-updater.js';
import { rollTable } from '../ui/tables/rollTable.js';
import { LOG_KINDS, UNRESOLVED_USER_ID } from '../utils/constants.js';

afterEach(cleanup);

const ui = { state: { roomMembers: [{ userId: '@aria:hs', displayname: 'Aria' }] } };
const entry = (over = {}) => ({
  kind: LOG_KINDS.DICE, html: '1d20 <b>14</b>', ts: '10:00', eventId: null, long: false, ...over,
});
const mountRow = (over, props = {}) =>
  render(h(SynthRow, { entry: entry(over), ui, expanded: false, onToggle: vi.fn(), ...props })).container;

describe('dice rows name the roller', () => {
  it('shows the roller display name before the roll', () => {
    const host = mountRow({ sender: '@aria:hs' });
    expect(host.querySelector('.log-synth-row__roller').textContent).toBe('Aria');
  });

  it('falls back to the user id localpart when the member has no display name', () => {
    const host = mountRow({ sender: '@bram:hs' });
    expect(host.querySelector('.log-synth-row__roller').textContent).toBe('bram');
  });

  it('shows no roller on a dice entry without a sender', () => {
    expect(mountRow().querySelector('.log-synth-row__roller')).toBeNull();
  });

  it('shows no roller on combat rows', () => {
    const host = mountRow({ kind: LOG_KINDS.COMBAT, sender: '@aria:hs' });
    expect(host.querySelector('.log-synth-row__roller')).toBeNull();
  });
});

describe('dice entries carry the roller', () => {
  it('a local roll logs the signed-in user as sender', async () => {
    const log = vi.fn();
    await handleDiceRollResult(
      { updateDiceResult: vi.fn(), _log: log, widgetManager: { userId: '@aria:hs' } },
      { detail: { expression: '1d20', total: 14, visibility: 'self' } },
    );
    expect(log.mock.calls[0][0]).toBe(LOG_KINDS.DICE);
    expect(log.mock.calls[0][2]).toEqual({ sender: '@aria:hs' });
  });

  it('a roll from a widget whose user did not resolve logs no sender', async () => {
    const log = vi.fn();
    await handleDiceRollResult(
      { updateDiceResult: vi.fn(), _log: log, widgetManager: { userId: UNRESOLVED_USER_ID } },
      { detail: { expression: '1d20', total: 14, visibility: 'self' } },
    );
    expect(log.mock.calls[0][2].sender).toBeNull();
  });

  it('a table roll from a widget whose user did not resolve logs no sender', () => {
    const log = vi.fn();
    const table = { name: 'Loot', entries: [{ text: 'a sword' }] };
    rollTable({
      state: { tables: new Map([['t1', table]]), items: new Map() },
      _log: log,
      _toast: vi.fn(),
      widgetManager: { userId: UNRESOLVED_USER_ID },
    }, 't1');
    expect(log.mock.calls[0][2].sender).toBeNull();
    cleanup();
    document.body.innerHTML = '';
  });

  it('a table roll logs the signed-in user as sender', () => {
    const log = vi.fn();
    const table = { name: 'Loot', entries: [{ text: 'a sword' }] };
    rollTable({
      state: { tables: new Map([['t1', table]]), items: new Map() },
      _log: log,
      _toast: vi.fn(),
      widgetManager: { userId: '@aria:hs' },
    }, 't1');
    expect(log.mock.calls[0][0]).toBe(LOG_KINDS.DICE);
    expect(log.mock.calls[0][2]).toEqual({ sender: '@aria:hs' });
    cleanup();
    document.body.innerHTML = '';
  });
});
