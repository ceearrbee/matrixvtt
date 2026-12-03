/**
 * The three combat automation controls. They are per-browser
 * preferences applied on change, so they sit outside the batched
 * campaign save.
 */
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { getCombatSettings, setCombatSetting } from '../../utils/combat-settings.js';
import { useStorageSubscription } from '../hooks/use-storage.js';
import { STORAGE_KEYS } from '../../utils/constants.js';
import { Field } from '../form-kit/Field.jsx';
import { CheckboxField } from './CheckboxField.jsx';

export function CombatAutomationFields() {
  const [settings, setSettings] = useState(getCombatSettings());
  // Cross-tab synced: another tab changing the initiative mode shows here too.
  const [initModeRaw, setInitMode] = useStorageSubscription(STORAGE_KEYS.INITIATIVE_MODE_OVERRIDE);

  const toggle = (key) => {
    const next = !settings[key];
    setCombatSetting(key, next);
    setSettings({ ...settings, [key]: next });
  };

  return h('div', { role: 'group', 'aria-label': 'Combat automation' }, [
    h(Field, {
      id: 'ca-init-mode', label: 'Initiative mode',
      help: 'How the turn order is worked out when combat starts. Saved in this browser.',
    }, (attrs) => h('select', {
      ...attrs, class: 'form-select', value: initModeRaw || 'auto',
      onChange: (e) => setInitMode(e.target.value),
    }, [
      h('option', { value: 'auto' }, 'Use ruleset default'),
      h('option', { value: 'individual' }, 'Everyone rolls their own'),
      h('option', { value: 'side' }, 'One roll per side (allies, enemies)'),
      h('option', { value: 'static' }, 'No roll, highest stat goes first'),
    ])),
    h(CheckboxField, {
      id: 'ca-auto-announce', label: 'Announce rounds',
      hint: 'Posts a line to chat when the round changes. Saved in this browser.',
      inputProps: { checked: settings.auto_announce_round, onChange: () => toggle('auto_announce_round') },
    }),
    h(CheckboxField, {
      id: 'ca-auto-reveal', label: 'Auto-reveal fog on move',
      hint: 'Clears fog around a token as it moves. Saved in this browser.',
      help: { term: 'fog', label: 'What fog of war does' },
      inputProps: { checked: settings.auto_reveal_fog, onChange: () => toggle('auto_reveal_fog') },
    }),
  ]);
}
