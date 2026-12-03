/**
 * The global menu put Install, the palette and Documentation among the
 * campaign and help rows. They now close the menu under "More", and the
 * Keyboard shortcuts row is gone because the header "?" opens the same
 * help. The help must stay reachable for a GM and a player.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/preact';
import { h } from 'preact';

vi.mock('../ui/pwa/install.js', () => ({
  installAvailable: () => true,
  promptInstall: vi.fn(),
}));

const { buildGlobalMenuItems } = await import('../ui/global-menu-items.js');
const { buildPaletteCommands } = await import('../ui/palette-commands.js');
const { Header } = await import('../ui/Header.jsx');

const ui = /** @type {any} */ ({ openSettings() {}, openMapsPanel() {} });
const items = (opts) => buildGlobalMenuItems(ui, opts);

afterEach(cleanup);

describe('More group', () => {
  it('holds Install, Search or run a command and Documentation', () => {
    const more = items({ isGM: true, canLeave: true }).filter((i) => i.group === 'More');
    expect(more.map((i) => i.key)).toEqual(['install', 'palette', 'docs']);
  });

  it('is the last group in the menu, with no stray row after it', () => {
    for (const isGM of [true, false]) {
      const all = items({ isGM, canLeave: true });
      expect(all.at(-1).group, `isGM ${isGM}`).toBe('More');
      const firstMore = all.findIndex((i) => i.group === 'More');
      expect(all.slice(firstMore).every((i) => i.group === 'More')).toBe(true);
    }
  });

  it('keeps Leave inside the Campaign group so it is not drawn under More', () => {
    const all = items({ isGM: true, canLeave: true });
    const campaign = all.map((i, n) => (i.group === 'Campaign' ? n : -1)).filter((n) => n >= 0);
    expect(campaign.at(-1) - campaign[0]).toBe(campaign.length - 1);
    expect(all.find((i) => i.key === 'leave').group).toBe('Campaign');
  });

  it('keeps every group at five items or fewer', () => {
    const counts = {};
    for (const i of items({ isGM: true, canLeave: true })) counts[i.group] = (counts[i.group] ?? 0) + 1;
    for (const [group, n] of Object.entries(counts)) expect(n, group).toBeLessThanOrEqual(5);
  });
});

describe('keyboard help', () => {
  it('has no menu row', () => {
    expect(items({ isGM: true, canLeave: false }).map((i) => i.key)).not.toContain('keys');
    expect(items({ isGM: false, canLeave: false }).map((i) => i.key)).not.toContain('keys');
  });

  it.each([true, false])('stays in the palette (GM: %s)', (isGM) => {
    const ids = buildPaletteCommands(ui, { isGM, combatActive: false }).map((c) => c.id);
    expect(ids).toContain('shortcuts');
  });

  it.each([true, false])('stays one click away on the header ? button (GM: %s)', (isGM) => {
    render(h(Header, {
      ui: {
        state: {
          isGM: () => isGM, settings: { name: 'R', gm_user_ids: [] },
          initiative: { active: false, order: [], round: 0, current_index: 0 }, roomMembers: [],
        },
        widgetManager: { userId: 'u', canLeave: false },
      },
    }));
    expect(screen.getByRole('button', { name: 'Keyboard shortcuts' })).toBeTruthy();
  });
});
