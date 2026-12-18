/**
 * The Settings dialog still saves the Basics and the collapsed Advanced
 * fields in one batch. Kept apart from campaignSettingsSections.test.jsx
 * because importing the dialog changes how Preact maps change events.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent } from '@testing-library/preact';
import { openSettingsModal } from '../ui/Settings.jsx';

class FakeState {
  static getGameSystemPresets() { return { dnd5e: { meta: { name: 'D&D 5e' } } }; }
  constructor() {
    this.settings = { name: 'Room', system: 'dnd5e', gm_user_ids: [], grid_px: 50, grid_type: 'hex_flat' };
    this.roomMembers = [];
  }
  isGM() { return true; }
}

afterEach(() => document.querySelectorAll('.modal-overlay').forEach((n) => n.remove()));

describe('saving from the Settings dialog', () => {
  it('reads Basics and the collapsed Advanced fields', async () => {
    const saveSettings = vi.fn().mockResolvedValue(undefined);
    const ui = /** @type {any} */ ({ state: new FakeState(), widgetManager: { roomId: '!r:hs' }, chat: {} });
    openSettingsModal(ui, /** @type {any} */ ({ saveSettings }));
    const q = (sel) => /** @type {HTMLInputElement} */ (document.querySelector(sel));
    fireEvent.input(q('#settings-name'), { target: { value: 'Lich Court' } });
    fireEvent.click(q('#settings-combat-follows-map'));
    expect(q('#settings-share-sight').checked).toBe(true);
    fireEvent.click(q('#settings-share-sight'));
    fireEvent.input(q('#settings-max-map-dim'), { target: { value: '4096' } });
    expect(q('#settings-max-map-dim').closest('details').hasAttribute('open')).toBe(false);

    q('#settings-form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    await vi.waitFor(() => expect(saveSettings).toHaveBeenCalled());
    expect(saveSettings.mock.calls[0][0].settings).toMatchObject({
      name: 'Lich Court', grid_px: 50, grid_type: 'hex_flat',
      combat_follows_map: false, max_map_dim: 4096, players_can_draw: true, share_sight: false,
    });
  });

  it('words the sight setting as the fog draws it: sighted tokens, with the party as the fallback', () => {
    const ui = /** @type {any} */ ({ state: new FakeState(), widgetManager: { roomId: '!r:hs' }, chat: {} });
    openSettingsModal(ui, /** @type {any} */ ({ saveSettings: vi.fn() }));
    const hint = document.querySelector('[data-hint-for="settings-share-sight"]')?.textContent ?? '';
    expect(hint).toContain('sight radius');
    expect(hint).toContain('if they have none');
    expect(hint).not.toContain('only through their own tokens');
  });
});
