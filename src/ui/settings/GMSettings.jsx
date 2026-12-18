/**
 * Campaign settings for the GM, mounted only when `state.isGM()` is true
 * (the rail hides the GM and Ruleset sections for players). Basics holds
 * what a new GM touches. Advanced and Backup are collapsed folds.
 */
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { Field } from '../form-kit/Field.jsx';
import { Section } from '../form-kit/Section.jsx';
import { CheckboxField } from './CheckboxField.jsx';
import { CombatAutomationFields } from './CombatAutomationFields.jsx';
import { BackupSection } from './BackupSection.jsx';
import { getAllGmUserIds } from '../../state/reader.js';

const GRID_TYPES = [
  ['square', 'Square'],
  ['hex_pointy', 'Hex (pointy-top)'],
  ['hex_flat', 'Hex (flat-top)'],
];

function GmList({ ui }) {
  const members = ui.state.roomMembers ?? [];
  const entries = getAllGmUserIds(ui.state).map((id) => {
    const member = members.find((m) => m.userId === id);
    return { id, label: member?.displayname ? `${member.displayname} (${id})` : id };
  });
  return h('div', { class: 'form-group' }, [
    h('div', { class: 'form-label' }, 'Can run the game'),
    h('div', { id: 'settings-gms', class: 'settings-readonly' },
      entries.length
        ? entries.map((gm) => h('div', { key: gm.id }, ['★ ', gm.label]))
        : 'No game masters found'),
    h('p', { class: 'form-hint' },
      'These people can edit everything. To change the list, set their role in your chat app\'s room settings.'),
  ]);
}

function Basics({ ui, refs }) {
  const [gridType, setGridType] = useState(ui.state.settings.grid_type || 'square');
  return h(Section, { title: 'Basics' }, [
    h(Field, { id: 'settings-name', label: 'Name', required: true }, (attrs) =>
      h('input', { ...attrs, type: 'text', defaultValue: ui.state.settings.name, ref: refs.name })),
    h(Field, { id: 'settings-grid-type', label: 'Grid type' }, (attrs) =>
      h('select', {
        ...attrs, class: 'form-select', ref: refs.gridType,
        value: gridType, onChange: (e) => setGridType(e.target.value),
      }, GRID_TYPES.map(([value, label]) => h('option', { value }, label)))),
    h(Field, { id: 'settings-grid', label: 'Grid size (pixels)', help: 'Width of one square on new maps, from 20 to 100.' }, (attrs) =>
      h('input', { ...attrs, type: 'number', defaultValue: ui.state.settings.grid_px, min: 20, max: 100, ref: refs.grid })),
    h(CheckboxField, {
      id: 'settings-players-can-draw', label: 'Players can draw on the map',
      hint: 'Covers drawings and templates. Players can always erase their own; you can erase anyone\'s.',
      inputProps: { ref: refs.playersCanDraw, defaultChecked: ui.state.settings.players_can_draw !== false },
    }),
    h(CheckboxField, {
      id: 'settings-share-sight', label: 'Players share sight',
      hint: 'Counts for tokens with a sight radius. On, every player sees through any player\'s. Off, each sees through their own, or the party\'s if they have none.',
      inputProps: { ref: refs.shareSight, defaultChecked: ui.state.settings.share_sight !== false },
    }),
    h(CheckboxField, {
      id: 'settings-light-sheets', label: 'Light sheets',
      hint: 'Each sheet shows health, attributes and actions. Everything else sits behind Show full sheet, for you and your players.',
      inputProps: { ref: refs.lightSheets, defaultChecked: ui.state.settings.light_sheets === true },
    }),
  ]);
}

function Advanced({ ui, refs }) {
  return h(Section, { title: 'Advanced', advanced: true }, [
    h(GmList, { ui }),
    h(CheckboxField, {
      id: 'settings-combat-follows-map', label: 'Combat follows the party between maps',
      hint: 'On, the initiative order survives a map switch, so a running fight can move rooms. Off, switching maps ends combat.',
      inputProps: { ref: refs.combatFollowsMap, defaultChecked: ui.state.settings.combat_follows_map !== false },
    }),
    h(Field, {
      id: 'settings-max-map-dim', label: 'Largest uploaded map (pixels)',
      help: 'Map images are shrunk to this on the longest edge before upload. Lower it if your server rejects large files.',
    }, (attrs) => h('input', {
      ...attrs, type: 'number', ref: refs.maxMapDim,
      defaultValue: ui.state.settings.max_map_dim || 2048, min: 512, max: 8192, step: 256,
    })),
    h(CombatAutomationFields, null),
  ]);
}

export function CampaignSettings({ ui, refs }) {
  return h('div', { class: 'settings-section' }, [
    h('h3', { class: 'settings-section__title' }, 'Campaign'),
    h(Basics, { ui, refs }),
    h(Advanced, { ui, refs }),
    h(BackupSection, { ui, onBeforeImport: refs.close }),
  ]);
}
