/**
 * Accessibility and display preferences.
 */

import { h } from 'preact';
import { useState } from 'preact/hooks';
import { getAccessibilitySettings, setAccessibilitySetting } from './settings-helpers.js';
import { readToolbarLabels, setToolbarLabels } from './toolbar-labels.js';
import { activeLook } from './look.js';
import { LOOKS, TOOLBAR_LABELS } from '../utils/ui-constants.js';

export function AccessibilityPanel({ ui }) {
  const userId = ui?.widgetManager?.userId ?? null;
  const [settings, setSettings] = useState(getAccessibilitySettings());
  const [toolbarLabels, setLabels] = useState(() => readToolbarLabels(userId));

  const toggle = (key) => {
    const newVal = !settings[key];
    setAccessibilitySetting(key, newVal);
    setSettings({ ...settings, [key]: newVal });
  };

  const onThemeChange = (e) => {
    const val = e.target.value;
    setAccessibilitySetting('theme', val);
    setSettings({ ...settings, theme: val });
  };

  const onLookChange = (e) => {
    const val = e.target.value;
    setAccessibilitySetting('look', val);
    setSettings({ ...settings, look: val });
  };
  const themeBlocksTable = settings.look === LOOKS.TABLE
    && activeLook(settings.look, settings.theme) === LOOKS.CLASSIC;

  const onToolbarLabels = (e) => {
    setToolbarLabels(userId, e.target.value);
    setLabels(e.target.value);
  };

  return h('div', { class: 'settings-section', role: 'group', 'aria-labelledby': 'acc-settings-title' }, [
    h('div', { class: 'settings-section__title', id: 'acc-settings-title' }, 'Accessibility & Display'),
    h('label', { class: 'form-label settings-toggle', title: 'Minimize UI animations' }, [
      h('input', { type: 'checkbox', id: 'acc-reduced-motion', checked: settings.reduced_motion, onChange: () => toggle('reduced_motion') }),
      ' Reduced motion',
    ]),
    h('label', { class: 'form-label settings-toggle', title: 'Letter keys pick map tools; turn off if you use speech input' }, [
      h('input', { type: 'checkbox', id: 'acc-single-key', checked: settings.single_key_shortcuts, onChange: () => toggle('single_key_shortcuts') }),
      ' Single-key shortcuts',
    ]),
    h('label', { class: 'form-label', for: 'acc-toolbar-labels', style: 'margin-top:var(--space-md);' }, 'Toolbar labels'),
    h('select', { id: 'acc-toolbar-labels', class: 'form-select', value: toolbarLabels, onChange: onToolbarLabels }, [
      h('option', { value: TOOLBAR_LABELS.AUTO }, 'Automatic (touch and wide screens)'),
      h('option', { value: TOOLBAR_LABELS.ON }, 'Always show'),
      h('option', { value: TOOLBAR_LABELS.OFF }, 'Never show'),
    ]),
    h('label', { class: 'form-label', for: 'acc-look', style: 'margin-top:var(--space-md);' }, 'Look'),
    h('select', {
      id: 'acc-look', class: 'form-select', value: settings.look, onChange: onLookChange,
      'aria-describedby': themeBlocksTable ? 'acc-look-hint' : undefined,
    }, [
      h('option', { value: LOOKS.TABLE }, 'Table'),
      h('option', { value: LOOKS.CLASSIC }, 'Classic'),
    ]),
    themeBlocksTable && h('small', { id: 'acc-look-hint', class: 'settings-hint' }, 'This theme opens Classic.'),
    h('label', { class: 'form-label', for: 'acc-theme', title: 'Pick a theme; Auto follows your OS setting', style: 'margin-top:var(--space-md);' }, 'Theme'),
    h('select', { id: 'acc-theme', class: 'form-select', 'aria-label': 'Theme', value: settings.theme, onChange: onThemeChange }, [
      h('option', { value: 'auto' }, 'Auto (follow system)'),
      h('option', { value: 'dark' }, 'Dark'),
      h('option', { value: 'light' }, 'Light'),
      h('option', { value: 'high-contrast' }, 'High contrast'),
      h('option', { value: 'nondescript' }, 'Nondescript'),
    ]),
  ]);
}
