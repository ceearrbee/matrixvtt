/** Which shell opens: the stored Look setting, unless the theme needs Classic. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { activeLook } from '../ui/look.js';
import {
  getAccessibilitySettings, setAccessibilitySetting, applyAccessibilitySettings,
} from '../ui/settings-helpers.js';
import { AccessibilityPanel } from '../ui/AccessibilityPanel.jsx';
import { lookSignal } from '../state/ui-signals.js';
import { LOOKS } from '../utils/ui-constants.js';
import { STORAGE_KEYS } from '../utils/constants.js';

beforeEach(() => { localStorage.clear(); applyAccessibilitySettings(); });
afterEach(() => { cleanup(); localStorage.clear(); applyAccessibilitySettings(); });

describe('activeLook', () => {
  it.each([
    [LOOKS.CLASSIC, 'auto', LOOKS.CLASSIC],
    [LOOKS.CLASSIC, 'dark', LOOKS.CLASSIC],
    [LOOKS.CLASSIC, 'high-contrast', LOOKS.CLASSIC],
    [LOOKS.TABLE, 'auto', LOOKS.TABLE],
    [LOOKS.TABLE, 'dark', LOOKS.TABLE],
    [LOOKS.TABLE, 'light', LOOKS.TABLE],
    [LOOKS.TABLE, 'high-contrast', LOOKS.CLASSIC],
    [LOOKS.TABLE, 'nondescript', LOOKS.CLASSIC],
    ['unknown', 'auto', LOOKS.TABLE],
    [undefined, 'auto', LOOKS.TABLE],
  ])('setting %s with theme %s opens %s', (setting, theme, expected) => {
    expect(activeLook(setting, theme)).toBe(expected);
  });
});

describe('look setting', () => {
  it('is Table until the user picks Classic', () => {
    expect(getAccessibilitySettings().look).toBe(LOOKS.TABLE);
    expect(lookSignal.value).toBe(LOOKS.TABLE);
  });

  it('is stored next to the theme and survives a reload', () => {
    setAccessibilitySetting('look', LOOKS.CLASSIC);
    expect(lookSignal.value).toBe(LOOKS.CLASSIC);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.ACCESSIBILITY)).look).toBe(LOOKS.CLASSIC);

    lookSignal.value = LOOKS.TABLE;
    applyAccessibilitySettings();
    expect(lookSignal.value).toBe(LOOKS.CLASSIC);
  });

  it('can be changed in the Accessibility & Display panel', () => {
    const { container } = render(h(AccessibilityPanel, { ui: null }));
    const select = container.querySelector('#acc-look');
    expect([...select.options].map((o) => o.textContent)).toEqual(['Table', 'Classic']);
    fireEvent.change(select, { target: { value: LOOKS.CLASSIC } });
    expect(lookSignal.value).toBe(LOOKS.CLASSIC);
  });

  it('says why Table is not showing under a theme that opens Classic', () => {
    setAccessibilitySetting('look', LOOKS.TABLE);
    const { container } = render(h(AccessibilityPanel, { ui: null }));
    const look = container.querySelector('#acc-look');
    expect(look.hasAttribute('aria-describedby')).toBe(false);

    fireEvent.change(container.querySelector('#acc-theme'), { target: { value: 'high-contrast' } });
    const hint = container.querySelector(`#${look.getAttribute('aria-describedby')}`);
    expect(hint.textContent).toBe('This theme opens Classic.');
  });
});
