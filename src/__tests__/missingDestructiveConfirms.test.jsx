// Clearing the recent list and deleting a character all ask first and say
// what goes with them.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, fireEvent, cleanup } from '@testing-library/preact';

const calls = vi.hoisted(() => ({ list: [] }));

vi.mock('../ui/confirm-dialogs.jsx', () => ({
  confirm: (message, onConfirm, options = {}) => { calls.list.push({ message, options }); },
  confirmed: async (message, options = {}) => { calls.list.push({ message, options }); return false; },
}));

vi.mock('../standalone/sessionStore.js', () => ({ clearRecentSessionsForUser: vi.fn(), loadRecentSessions: () => [] }));

import { DiscoveryScreen } from '../standalone/DiscoveryScreen.jsx';
import { clearRecentSessionsForUser } from '../standalone/sessionStore.js';
import { deleteCharacter } from '../ui/entity/deletion.js';

function last() {
  return calls.list[calls.list.length - 1];
}

beforeEach(() => { calls.list.length = 0; });
afterEach(() => { cleanup(); document.body.innerHTML = ''; });

describe('recent campaigns', () => {
  it('asks before clearing the list', async () => {
    const app = { auth: { userId: '@a:hs' }, loadDiscovery: vi.fn(), appLog: { add: () => {} } };
    const { container } = render(h(DiscoveryScreen, { app }));
    fireEvent.click(container.querySelector('#clear-recent-btn'));
    await Promise.resolve();
    expect(last().options.confirmText).toBe('Clear list');
    expect(clearRecentSessionsForUser).not.toHaveBeenCalled();
  });
});

describe('character delete', () => {
  it('says its items and spells go too', () => {
    const ui = {
      state: {
        characters: new Map([['c1', { name: 'Borin', inventory_ids: ['i1'], spell_ids: ['s1'] }]]),
        tokens: new Map(),
      },
    };
    deleteCharacter(ui, 'c1');
    const { container } = render(last().message);
    expect(container.textContent).toMatch(/items/);
    expect(container.textContent).toMatch(/spells/);
  });
});
