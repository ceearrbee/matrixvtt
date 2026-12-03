import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent } from '@testing-library/preact';
import { openSettingsModal as openSettingsModalReal } from '../ui/Settings.jsx';

const openSettingsModal = /** @type {any} */ (openSettingsModalReal);

function makeUi() {
  return /** @type {any} */ ({
    state: { isGM: () => false, settings: { name: 'Room', gm_user_ids: [] }, roomMembers: [] },
    widgetManager: { roomId: '!r:hs', getApi: () => null },
    chat: {},
  });
}

afterEach(() => {
  document.querySelectorAll('.modal-overlay').forEach((n) => n.remove());
});

function selectedId() {
  return document.querySelector('[role="tab"][aria-selected="true"]')?.id;
}

describe('settings section rail keys', () => {
  it('arrow keys, Home and End move between sections', () => {
    openSettingsModal(makeUi(), { saveSettings: vi.fn() });
    const rail = /** @type {HTMLElement} */ (document.querySelector('[role="tablist"]'));
    /** @type {HTMLElement} */ (document.querySelector('#settings-tab-player')).focus();
    fireEvent.keyDown(rail, { key: 'ArrowDown' });
    expect(selectedId()).toBe('settings-tab-appearance');
    expect(document.activeElement?.id).toBe('settings-tab-appearance');
    fireEvent.keyDown(rail, { key: 'End' });
    expect(selectedId()).toBe('settings-tab-about');
    fireEvent.keyDown(rail, { key: 'Home' });
    expect(selectedId()).toBe('settings-tab-player');
  });
});
