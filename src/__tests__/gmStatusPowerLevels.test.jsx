import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, fireEvent, cleanup } from '@testing-library/preact';
import { PresenceBadge } from '../ui/PresenceBadge.jsx';
import { openSettingsModal } from '../ui/Settings.jsx';
import { withFacade } from './helpers/withFacade.js';

function makeUi({ isGM = false, powerLevels = { users: {}, users_default: 0 }, gmUserIds = [], roomMembers = [] } = {}) {
  const state = withFacade({
    isGM: () => isGM,
    powerLevels,
    roomMembers,
    settings: {
      name: 'Campaign',
      system: 'dnd5e',
      grid_px: 40,
      gm_user_ids: gmUserIds,
    },
    constructor: {
      getGameSystemPresets: () => ({ dnd5e: { meta: { name: 'D&D 5e' } } }),
    },
    sendStateEvent: vi.fn().mockResolvedValue({}),
  });
  return {
    state,
    widgetManager: { userId: isGM ? '@realgm:hs' : '@player:hs', roomId: '!r:hs', getApi: () => null },
    chat: { setAnnouncementSettings: vi.fn(), announcements: {} },
    _toast: vi.fn(),
  };
}

describe('Truthful GM status display (power levels, not settings.gm_user_ids)', () => {
  beforeEach(() => { document.body.innerHTML = ''; });
  afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
  });

  it('PresenceBadge marks GMs from powerLevels >= 50 and ignores settings.gm_user_ids', () => {
    const ui = makeUi({
      isGM: false,
      powerLevels: { users: { '@realgm:hs': 50, '@fakegm:hs': 0 }, users_default: 0 },
      gmUserIds: ['@fakegm:hs'],
      roomMembers: [
        { userId: '@realgm:hs', displayname: 'RealGM' },
        { userId: '@fakegm:hs', displayname: 'FakeGM' },
      ],
    });
    const { container } = render(h(PresenceBadge, { ui, isGM: false }));
    const rows = Array.from(container.querySelectorAll('.presence-member'));
    const realRow = rows.find((r) => r.textContent.includes('RealGM'));
    const fakeRow = rows.find((r) => r.textContent.includes('FakeGM'));
    expect(realRow.querySelector('svg')).not.toBeNull();
    expect(fakeRow.querySelector('svg')).toBeNull();
  });

  it('offers Make GM for players only, and only to a GM who may change the levels', () => {
    const offered = (mine) => {
      const ui = makeUi({
        isGM: true,
        powerLevels: { users: { '@realgm:hs': mine, '@second:hs': 50 }, users_default: 0, events: { 'm.room.power_levels': 100 } },
        roomMembers: ['realgm', 'second', 'bob'].map((n) => ({ userId: `@${n}:hs`, displayname: n })),
      });
      ui.state.widgetManager = ui.widgetManager;
      const { container } = render(h(PresenceBadge, { ui, isGM: true }));
      const names = [...container.querySelectorAll('button')].map((b) => b.getAttribute('aria-label')).filter((n) => /GM/.test(n));
      cleanup();
      return names;
    };
    expect(offered(100)).toEqual(['Make bob a GM']);
    expect(offered(50)).toEqual([]);
  });

  it('Settings About tab displays GMs from powerLevels >= 50 and ignores settings.gm_user_ids', () => {
    const ui = makeUi({
      isGM: false,
      powerLevels: { users: { '@realgm:hs': 100, '@fakegm:hs': 0 }, users_default: 0 },
      gmUserIds: ['@fakegm:hs'],
      roomMembers: [
        { userId: '@realgm:hs', displayname: 'Dana' },
        { userId: '@fakegm:hs', displayname: 'Mallory' },
      ],
    });
    openSettingsModal(ui, { saveSettings: vi.fn() }, { initialSection: 'about' });
    const aboutPanel = document.getElementById('settings-panel-about');
    expect(aboutPanel.textContent).toContain('Dana');
    expect(aboutPanel.textContent).not.toContain('Mallory');
  });

  it('Settings About tab shows No GMs assigned when nobody has PL >= 50 even if gm_user_ids is populated', () => {
    const ui = makeUi({
      isGM: false,
      powerLevels: { users: { '@fakegm:hs': 0 }, users_default: 0 },
      gmUserIds: ['@fakegm:hs'],
      roomMembers: [{ userId: '@fakegm:hs', displayname: 'Mallory' }],
    });
    openSettingsModal(ui, { saveSettings: vi.fn() }, { initialSection: 'about' });
    const aboutPanel = document.getElementById('settings-panel-about');
    expect(aboutPanel.textContent).toContain('No GMs assigned');
    expect(aboutPanel.textContent).not.toContain('Mallory');
  });

  it('GM Settings renders read-only room GM list from powerLevels instead of editable GM User IDs textarea', async () => {
    const saveSettings = vi.fn().mockResolvedValue(undefined);
    const ui = makeUi({
      isGM: true,
      powerLevels: { users: { '@realgm:hs': 100 }, users_default: 0 },
      gmUserIds: ['@stale:hs'],
      roomMembers: [{ userId: '@realgm:hs', displayname: 'Dana' }],
    });
    openSettingsModal(ui, { saveSettings });

    expect(document.querySelector('textarea#settings-gms')).toBeNull();
    const gmsEl = document.getElementById('settings-gms');
    expect(gmsEl).not.toBeNull();
    expect(gmsEl.textContent).toContain('@realgm:hs');
    expect(gmsEl.textContent).not.toContain('@stale:hs');

    const form = document.getElementById('settings-form');
    fireEvent.submit(form);
    await vi.waitFor(() => expect(saveSettings).toHaveBeenCalledOnce());
    expect(saveSettings.mock.calls[0][0].settings.gm_user_ids).toEqual(['@stale:hs']);
  });
});
