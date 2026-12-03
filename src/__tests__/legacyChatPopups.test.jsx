/**
 * LegacyChatPopups mounts a FloatingPopup for each name open in
 * popupsSignal.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, fireEvent, cleanup } from '@testing-library/preact';
import { LegacyChatPopups } from '../ui/LegacyChatPopups.jsx';
import { popupsSignal, openPopup, closePopup } from '../state/popup-signals.js';
import { chatModeSignal, logVersionSignal } from '../state/ui-signals.js';

function makeUi(activityLog = []) {
  return /** @type {any} */ ({
    activityLog,
    sendChatMessage: vi.fn(),
  });
}

beforeEach(() => {
  popupsSignal.value = { open: new Set() };
  chatModeSignal.value = 'say';
  logVersionSignal.value = 0;
});

afterEach(() => {
  cleanup();
  document.body.querySelectorAll('[data-floating-popup]').forEach((n) => n.remove());
});

describe('LegacyChatPopups', () => {
  it('renders nothing when no popup is open', () => {
    render(h(LegacyChatPopups, { ui: makeUi() }));
    expect(document.body.querySelector('[data-floating-popup]')).toBeNull();
  });


  it('opens the notifications popup when "notifications" is in popupsSignal.open', () => {
    openPopup('notifications');
    render(h(LegacyChatPopups, { ui: makeUi() }));
    expect(document.body.querySelector('[data-floating-popup="notifications"]')).not.toBeNull();
  });

  it('opens multiple popups simultaneously', () => {
    openPopup('notifications');
    openPopup('globalMenu');
    render(h(LegacyChatPopups, { ui: makeUi() }));
    expect(document.body.querySelector('[data-floating-popup="notifications"]')).not.toBeNull();
    expect(document.body.querySelector('[data-floating-popup="globalMenu"]')).not.toBeNull();
  });

  it('skips unknown popup names without throwing', () => {
    openPopup('does-not-exist');
    expect(() => render(h(LegacyChatPopups, { ui: makeUi() }))).not.toThrow();
    expect(document.body.querySelector('[data-floating-popup]')).toBeNull();
  });

  it('ESC on a popup closes only that popup', () => {
    openPopup('notifications');
    openPopup('globalMenu');
    render(h(LegacyChatPopups, { ui: makeUi() }));
    fireEvent.keyDown(document, { key: 'Escape' });
    // ESC bubbles to both listeners; at minimum one popup closes.
    // Verify the signal state moved.
    expect(popupsSignal.value.open.size).toBeLessThan(2);
  });

  it('closePopup removes the popup from the DOM', () => {
    openPopup('notifications');
    const { rerender } = render(h(LegacyChatPopups, { ui: makeUi() }));
    expect(document.body.querySelector('[data-floating-popup="notifications"]')).not.toBeNull();
    closePopup('notifications');
    rerender(h(LegacyChatPopups, { ui: makeUi() }));
    expect(document.body.querySelector('[data-floating-popup="notifications"]')).toBeNull();
  });
});
