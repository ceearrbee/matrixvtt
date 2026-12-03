// Moving between Settings sections keeps unsaved edits, so a ruleset picked in
// one section is still picked when the GM saves from another.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent } from '@testing-library/preact';
import { openSettingsModal as openSettingsModalReal } from '../ui/Settings.jsx';

const openSettingsModal = /** @type {any} */ (openSettingsModalReal);

class FakeState {
  static getGameSystemPresets() {
    return {
      dnd5e: { meta: { name: 'D&D 5e' } },
      fate: { meta: { name: 'FATE' } },
    };
  }
  constructor() {
    this.settings = { name: 'Room', system: 'dnd5e', gm_user_ids: [], grid_px: 50, grid_type: 'hex_flat', players_can_draw: false };
    this.roomMembers = [];
  }
  isGM() { return true; }
}

function makeUi() {
  return /** @type {any} */ ({
    state: new FakeState(),
    widgetManager: { roomId: '!r:hs', getApi: () => null },
    chat: {},
  });
}

afterEach(() => {
  document.querySelectorAll('.modal-overlay').forEach((n) => n.remove());
});

const tab = (key) => /** @type {HTMLElement} */ (document.querySelector(`#settings-tab-${key}`));

describe('settings sections keep unsaved edits', () => {
  it('keeps a picked ruleset across a section switch', () => {
    openSettingsModal(makeUi(), { saveSettings: vi.fn() });
    fireEvent.click(tab('ruleset'));
    fireEvent.click(/** @type {HTMLElement} */ (document.querySelector('[data-ruleset-option="fate"]')));
    fireEvent.click(tab('gm'));
    fireEvent.click(tab('ruleset'));
    expect(/** @type {HTMLInputElement} */ (document.querySelector('#settings-system')).value).toBe('fate');
  });

  it('keeps a typed campaign name across a section switch', () => {
    openSettingsModal(makeUi(), { saveSettings: vi.fn() });
    const name = /** @type {HTMLInputElement} */ (document.querySelector('#settings-name'));
    fireEvent.input(name, { target: { value: 'Curse of the Lich' } });
    fireEvent.click(tab('ruleset'));
    fireEvent.click(tab('gm'));
    expect(/** @type {HTMLInputElement} */ (document.querySelector('#settings-name')).value).toBe('Curse of the Lich');
  });

  it('opens with the saved values selected and keeps changed ones across a switch', () => {
    openSettingsModal(makeUi(), { saveSettings: vi.fn() });
    const gridType = /** @type {HTMLSelectElement} */ (document.querySelector('#settings-grid-type'));
    const draw = /** @type {HTMLInputElement} */ (document.querySelector('#settings-players-can-draw'));
    expect(gridType.value).toBe('hex_flat');
    expect(draw.checked).toBe(false);
    gridType.value = 'square';
    gridType.dispatchEvent(new Event('change', { bubbles: true }));
    fireEvent.click(draw);
    fireEvent.click(tab('about'));
    fireEvent.click(tab('gm'));
    expect(gridType.value).toBe('square');
    expect(draw.checked).toBe(true);
  });
});
