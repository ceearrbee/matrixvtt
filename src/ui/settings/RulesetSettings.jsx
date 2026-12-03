/**
 * Game system picker for the GM. The list and the preview stay open.
 * The full definition and the four ruleset file buttons sit in a
 * collapsed Advanced section.
 */
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { FilePickButton } from '../FilePickButton.jsx';
import { openRulesetValidator } from '../RulesetValidator.jsx';
import { SaveToLibraryButton } from '../library/SaveToLibraryButton.jsx';
import { rulesetFacts } from '../library/preview-facts.js';
import { RulesetDetail } from './RulesetDetail.jsx';
import { HelpIcon } from '../HelpIcon.jsx';
import { Section } from '../form-kit/Section.jsx';
import { LIBRARY_KIND } from '../../utils/constants.js';
import { rulesetOptions } from './system-choice.js';

function presetFacts(key, preset) {
  return rulesetFacts({
    system: key,
    version: preset.meta?.version,
    author: preset.meta?.author,
    license: preset.meta?.license,
    attributes: preset.attributes,
    skills: preset.skills,
    conditions: preset.conditions,
    saves: preset.saves,
    damage_types: preset.damage_types,
    item_kinds: preset.item_kinds,
  });
}

function RulesetFiles({ ui, ops, refs }) {
  return h('div', { class: 'form-group' }, [
    h('div', { class: 'form-label' }, 'Ruleset file'),
    h('div', { class: 'settings-btn-row' }, [
      h('button', { type: 'button', class: 'dbt dbt--sm', onClick: () => ops.exportRuleset() }, 'Export Ruleset'),
      h(SaveToLibraryButton, {
        ui, kind: LIBRARY_KIND.RULESET, compact: false, label: 'Save to library',
        entity: { name: ui.state.settings.systemConfig?.name || ui.state.settings.system },
        ruleset: { system: ui.state.settings.system, systemConfig: ui.state.settings.systemConfig },
      }),
      h(FilePickButton, {
        label: 'Import ruleset', accept: '.json,.vttruleset.json',
        onFile: (f) => { refs.close?.(); ops.importRuleset(f); },
      }),
      h('button', { type: 'button', class: 'dbt dbt--sm', onClick: () => openRulesetValidator() }, 'Check ruleset file'),
    ]),
  ]);
}

export function RulesetSettings({ ui, ops, refs }) {
  const presets = rulesetOptions(ui.state.constructor.getGameSystemPresets(), ui.state.settings);
  const current = ui.state.settings.system;
  const [selected, setSelected] = useState(current in presets ? current : Object.keys(presets)[0]);
  const preset = presets[selected] || {};
  const facts = presetFacts(selected, preset);
  const hasSpells = Array.isArray(preset.spell_schools) && preset.spell_schools.length > 0;

  return h('div', { class: 'settings-section' }, [
    h('h3', { class: 'settings-section__title' }, ['Ruleset', h(HelpIcon, { term: 'ruleset' })]),
    // The batched Save reads refs.system; the browser drives it.
    h('input', { type: 'hidden', id: 'settings-system', ref: refs.system, value: selected }),
    h('div', { class: 'ruleset-browser' }, [
      h('ul', { class: 'ruleset-list', role: 'listbox', 'aria-label': 'Game systems' },
        Object.entries(presets).map(([key, p]) => h('li', { key },
          h('button', {
            type: 'button', role: 'option',
            class: `ruleset-list__item${key === selected ? ' ruleset-list__item--on' : ''}`,
            'aria-selected': String(key === selected),
            'data-ruleset-option': key,
            onClick: () => setSelected(key),
          }, [
            h('span', { class: 'ruleset-list__name' }, p.meta?.name ?? key),
            key === current && h('span', { class: 'ruleset-list__badge' }, 'Current'),
          ]))),
      ),
      h('div', { class: 'ruleset-preview' }, [
        h('div', { class: 'ruleset-preview__title' }, preset.meta?.name ?? selected),
        selected === current
          ? h('p', { class: 'settings-hint' }, 'The active system for this campaign.')
          : h('p', { class: 'settings-hint' }, 'Preview. Use Save Settings to switch the campaign to this system.'),
        facts.length > 0 && h('dl', { class: 'ruleset-facts' },
          facts.flatMap((f) => [h('dt', { key: `${f.label}-t` }, f.label), h('dd', { key: `${f.label}-d` }, f.value)])),
        h('div', { class: 'ruleset-preview__flag' }, hasSpells ? '✦ Includes a spell system' : 'No spell system'),
      ]),
    ]),
    h(Section, { title: 'Advanced', advanced: true }, [
      h('div', { class: 'form-group' }, [
        h('div', { class: 'form-label' }, 'Full definition'),
        h('p', { class: 'form-hint' }, 'Every section this system defines. Expand any to inspect it.'),
        h(RulesetDetail, { preset }),
      ]),
      h(RulesetFiles, { ui, ops, refs }),
    ]),
  ]);
}
