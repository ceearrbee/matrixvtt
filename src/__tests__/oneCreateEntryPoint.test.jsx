/**
 * Creating something starts from the header's + New menu or a per-tab
 * "+ Add X". The GM tools panel has no Add tab (gmToolsTrim.test.jsx).
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, cleanup } from '@testing-library/preact';
import { h } from 'preact';
import { Header } from '../ui/Header.jsx';

vi.mock('../ui/NewEntityMenu.jsx', () => ({ openNewMenu: vi.fn() }));
const { openNewMenu } = await import('../ui/NewEntityMenu.jsx');

const ui = /** @type {any} */ ({
  state: {
    isGM: () => true, settings: { name: 'R', gm_user_ids: [] },
    initiative: { active: false, order: [], round: 0, current_index: 0 }, roomMembers: [],
  },
  widgetManager: { userId: 'u', canLeave: false },
});

describe('the one create entry point', () => {
  afterEach(() => { cleanup(); });

  it('is the header + New button, which opens the shared create menu', () => {
    render(h(Header, { ui }));
    const btn = /** @type {HTMLElement} */ (document.getElementById('new-entity-btn'));
    expect(btn).toBeTruthy();
    btn.click();
    expect(openNewMenu).toHaveBeenCalledWith(ui);
  });
});
