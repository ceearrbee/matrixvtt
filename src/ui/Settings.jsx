/**
 * The settings dialog. A section rail (vertical tabs) on
 * the left switches the visible panel on the right; every panel stays
 * mounted (hidden when inactive) so the GM room-settings form keeps its
 * refs across section switches. Rendered into a fresh `.modal-overlay`
 * removed on close. Entry point: {@link openSettingsModal}.
 *
 * Sections: GM / Campaign + Ruleset (GM-only) write room state via
 * `ops.saveSettings`; Player + Appearance + Accessibility are per-user
 * preferences applied immediately (localStorage), not room state.
 */

import { h } from 'preact';
import { Modal } from './Modal.jsx';
import { openModal } from './modal-host.js';
import { MODAL_WIDTHS } from '../utils/ui-constants.js';
import { useRef, useState } from 'preact/hooks';
import { VTT_EVENTS, LAYOUT_MODES } from '../utils/constants.js';
import { AccessibilityPanel } from './AccessibilityPanel.jsx';
import { TurnNotifySettings } from './notify/TurnNotifySettings.jsx';
import { ApiStatus } from './sync/ApiStatus.jsx';
import { createSettingsOps } from './capabilities/settings-ops.js';
import { CampaignSettings } from './settings/GMSettings.jsx';
import { RulesetSettings } from './settings/RulesetSettings.jsx';
import { SettingsActions, SettingsAdvanced } from './settings/SettingsActions.jsx';
import { PrivacyNotice } from './settings/PrivacyNotice.jsx';
import { layoutModeSignal } from '../state/ui-signals.js';
import { yjsDocDiagnostics, formatBytes } from '../state/yjs-diagnostics.js';
import { setLayoutMode } from './ui-mode.js';
import { systemConfigFor } from './settings/system-choice.js';
import { onTablistKeyDown } from './hooks/use-roving-tabindex.js';
import { getAllGmUserIds } from '../state/reader.js';
import { confirmAsync } from './confirm-dialogs.jsx';

export function gmDisplayNames(gmUserIds, members) {
  return gmUserIds.map((id) => members.find((m) => m.userId === id)?.displayname || id);
}

function LayoutModeControl({ ui }) {
  const current = layoutModeSignal.value;
  const userId = ui.widgetManager?.userId ?? null;
  const opt = (mode, label, hint) => h('button', {
    type: 'button',
    class: `dbt settings-choice${current === mode ? ' settings-choice--on' : ''}`,
    'aria-pressed': String(current === mode),
    onClick: () => setLayoutMode(userId, mode),
  }, [h('span', { class: 'settings-choice__label' }, label), h('span', { class: 'settings-choice__hint' }, hint)]);
  return h('fieldset', { class: 'form-group form-fieldset' }, [
    h('legend', { class: 'form-label' }, 'Layout'),
    h('div', { class: 'settings-choices' }, [
      opt(LAYOUT_MODES.TEXT, 'Text', 'Labeled index & tabs'),
      opt(LAYOUT_MODES.ICON, 'Icon', 'Compact icon rail'),
    ]),
    h('small', { class: 'settings-hint' }, 'Your personal view. Not shared with the campaign. On phones the icon rail is always used.'),
  ]);
}

function PlayerSettings({ ui, refs }) {
  return h('div', { class: 'settings-section' }, [
    h('h3', { class: 'settings-section__title' }, 'Player'),
    h('fieldset', { class: 'form-group form-fieldset' }, [
      h('legend', { class: 'form-label' }, 'Chat announcements'),
      h('label', { class: 'settings-toggle' }, [
        h('input', { type: 'checkbox', id: 'announce-damage', ref: refs.annDamage, defaultChecked: ui.chat?.announcements?.damage !== false }),
        h('span', null, 'Damage and healing'),
      ]),
      h('label', { class: 'settings-toggle' }, [
        h('input', { type: 'checkbox', id: 'announce-combat', ref: refs.annCombat, defaultChecked: ui.chat?.announcements?.combat !== false }),
        h('span', null, 'Combat start, turns and end'),
      ]),
      h('label', { class: 'settings-toggle' }, [
        h('input', { type: 'checkbox', id: 'announce-map', ref: refs.annMap, defaultChecked: ui.chat?.announcements?.mapChanges !== false }),
        h('span', null, 'Map changes'),
      ]),
      h('small', { class: 'settings-hint' }, 'Which of your actions post a line to the shared chat.'),
    ]),
    h(TurnNotifySettings, { ui }),
  ]);
}

function AppearanceSettings({ ui }) {
  const inTable = typeof document !== 'undefined' && !!document.querySelector('[data-shell="table"]');
  return h('div', { class: 'settings-section' }, [
    h('h3', { class: 'settings-section__title' }, 'Appearance and accessibility'),
    h('p', { class: 'settings-hint' }, 'Appearance changes apply immediately on this device.'),
    !inTable && h(LayoutModeControl, { ui }),
    h(AccessibilityPanel, { ui }),
  ]);
}

function AboutSection({ ui, isGM, ops, onClose }) {
  const docDiag = yjsDocDiagnostics(ui.state?.yjs?.doc);
  const gmIds = getAllGmUserIds(ui.state);
  return h('div', { class: 'settings-section' }, [
    h('h3', { class: 'settings-section__title' }, 'About'),
    !isGM && h('div', { class: 'form-group' }, [
      h('label', { class: 'form-label' }, 'Game masters'),
      gmIds.length
        ? h('div', { class: 'settings-readonly' },
          gmDisplayNames(gmIds, ui.state.roomMembers ?? []).map((name) => h('div', { key: name }, ['★ ', name])))
        : h('div', { class: 'settings-readonly' }, 'No GMs assigned'),
    ]),
    h('div', { class: 'form-group' }, [
      h('label', { class: 'form-label' }, 'Sync status'),
      h('div', { id: 'api-status-content', class: 'settings-readonly' }, h(ApiStatus, { ui })),
    ]),
    h('details', { class: 'form-group settings-diagnostics' }, [
      h('summary', { class: 'form-label' }, 'Diagnostics'),
      h('div', { class: 'form-group' }, [
        h('label', { class: 'form-label' }, 'Room ID'),
        h('code', { id: 'settings-room-id', class: 'settings-room-id', title: 'Click to select' }, ui.widgetManager.roomId || ''),
        h('small', { class: 'settings-hint' }, 'The Matrix room that stores this campaign. Share it with players who already run a Matrix client.'),
      ]),
      isGM && h('div', { class: 'form-group' }, [
        h('label', { class: 'form-label' }, 'Debug bar'),
        h('button', {
          type: 'button', class: 'dbt dbt--sm', id: 'toggle-debug-bar',
          onClick: () => ui.toggleDebugMode?.(),
        }, 'Toggle debug bar'),
        h('small', { class: 'settings-hint' },
          'Shows sync and send-queue counters along the bottom of the window. Ctrl+Shift+D does the same.'),
      ]),
      h('div', { class: 'form-group' }, [
        h('label', { class: 'form-label' }, 'Campaign data'),
        h('div', { class: 'settings-readonly', 'data-yjs-diagnostics': true },
          docDiag
            ? `${formatBytes(docDiag.encodedBytes)} encoded · ${docDiag.totalClock} operations · ${docDiag.clients} client ids`
            : 'Not connected'),
        h('small', { class: 'settings-hint' },
          'Every new player downloads this. It grows with edits; if it reaches several megabytes, please report it.'),
      ]),
    ]),
    h(PrivacyNotice, null),
    h('div', { class: 'form-group' }, [
      h('label', { class: 'form-label' }, 'Credits'),
      h('p', { class: 'editorial-body', style: 'font-size: 0.9em;' }, [
        'Built-in icons from ',
        h('a', { href: 'https://game-icons.net', target: '_blank', rel: 'noopener' }, 'game-icons.net'),
        ', licensed ',
        h('a', { href: 'https://creativecommons.org/licenses/by/3.0/', target: '_blank', rel: 'noopener' }, 'CC-BY 3.0'),
        '. ',
        h('a', { href: `${import.meta.env.BASE_URL}icons/LICENSE.txt`, target: '_blank', rel: 'noopener' }, 'Full credits.'),
      ]),
      h('p', { class: 'editorial-body', style: 'font-size: 0.9em;' }, [
        'Map background tiles from ',
        h('a', { href: 'https://ambientcg.com', target: '_blank', rel: 'noopener' }, 'ambientCG'),
        ', released ',
        h('a', { href: 'https://creativecommons.org/publicdomain/zero/1.0/', target: '_blank', rel: 'noopener' }, 'CC0 1.0'),
        '. ',
        h('a', { href: `${import.meta.env.BASE_URL}backgrounds/LICENSE.txt`, target: '_blank', rel: 'noopener' }, 'Full credits.'),
      ]),
    ]),
    h(SettingsAdvanced, { ui, ops, isGM, onClose }),
  ]);
}

function SettingsModal({ ui, ops, onClose, initialSection = null }) {
  const isGM = ui.state.isGM();
  const refs = {
    // GMSettings' import rows close the modal before handing the file
    // off, so the progress modal isn't stacked behind this one.
    close: onClose,
    name: useRef(null), system: useRef(null), grid: useRef(null), gridType: useRef(null),
    combatFollowsMap: useRef(null), playersCanDraw: useRef(null), shareSight: useRef(null), lightSheets: useRef(null), maxMapDim: useRef(null),
    annDamage: useRef(null), annCombat: useRef(null), annMap: useRef(null),
  };

  const sections = [
    isGM && { key: 'gm', label: 'GM · Campaign', body: h(CampaignSettings, { ui, refs }) },
    isGM && { key: 'ruleset', label: 'Ruleset', body: h(RulesetSettings, { ui, ops, refs }) },
    { key: 'player', label: 'Player', body: h(PlayerSettings, { ui, refs }) },
    { key: 'appearance', label: 'Appearance', body: h(AppearanceSettings, { ui }) },
    { key: 'about', label: 'About', body: h(AboutSection, { ui, isGM, ops, onClose }) },
  ].filter(Boolean);

  const [active, setActive] = useState(
    sections.some((s) => s.key === initialSection) ? initialSection : sections[0].key,
  );

  const onSubmit = async (e) => {
    e.preventDefault();
    try {
      let settings;
      if (isGM) {
        const selectedSystem = refs.system.current.value;
        settings = {
          name: refs.name.current.value,
          system: selectedSystem,
          systemConfig: systemConfigFor(selectedSystem, ui.state.settings, ui.state.constructor.getGameSystemPresets()),
          grid_px: parseInt(refs.grid.current.value),
          grid_type: refs.gridType.current?.value || 'square',
          combat_follows_map: refs.combatFollowsMap.current?.checked !== false,
          players_can_draw: refs.playersCanDraw.current?.checked !== false,
          share_sight: refs.shareSight.current?.checked !== false,
          light_sheets: refs.lightSheets.current?.checked === true,
          max_map_dim: parseInt(refs.maxMapDim.current?.value, 10) || 2048,
          gm_user_ids: Array.isArray(ui.state.settings.gm_user_ids) ? ui.state.settings.gm_user_ids : [],
        };
      }
      const announcements = {
        damage: refs.annDamage.current.checked,
        combat: refs.annCombat.current.checked,
        mapChanges: refs.annMap.current.checked,
      };
      const commitSave = async () => {
        await ops.saveSettings({ settings, announcements });
        onClose();
      };
      const currentSystem = ui.state.settings?.system;
      const charCount = ui.state.characters?.size ?? 0;
      const npcCount = ui.state.npcs?.size ?? 0;
      if (isGM && settings && settings.system !== currentSystem && (charCount > 0 || npcCount > 0)) {
        confirmAsync(
          `Existing character (${charCount}) and NPC (${npcCount}) sheets were created under the previous ruleset. Switching rulesets may leave some fields or stats mismatched with the new system.`,
          commitSave,
          {
            title: 'Switch campaign ruleset?',
            confirmText: 'Switch ruleset',
            busyText: 'Saving…',
            id: 'confirm-ruleset-switch-modal',
          },
        );
        return;
      }
      await commitSave();
    } catch (err) {
      window.dispatchEvent(new CustomEvent(VTT_EVENTS.ERROR, { detail: { message: 'Failed to save settings', error: err } }));
    }
  };

  return h(Modal, {
    id: 'settings-modal',
    title: 'Settings',
    contentClass: 'settings-modal',
    maxWidth: MODAL_WIDTHS.LARGE,
    guardUnsaved: true,
    onClose,
  },
    h('form', { id: 'settings-form', onSubmit }, [
        h('div', { class: 'settings-layout' }, [
          h('div', {
            class: 'settings-rail', role: 'tablist', 'aria-label': 'Settings sections',
            'aria-orientation': 'vertical', onKeyDown: onTablistKeyDown,
          },
            sections.map((s) => h('button', {
              key: s.key, type: 'button', role: 'tab',
              id: `settings-tab-${s.key}`,
              class: `settings-rail__item${active === s.key ? ' settings-rail__item--on' : ''}`,
              'aria-selected': String(active === s.key),
              'aria-controls': `settings-panel-${s.key}`,
              tabindex: active === s.key ? '0' : '-1',
              onClick: () => setActive(s.key),
            }, s.label))),
          // All panels stay mounted (hidden when inactive) so the GM
          // room-settings refs survive section switches.
          h('div', { class: 'settings-panel' },
            sections.map((s) => h('div', {
              key: s.key, role: 'tabpanel', id: `settings-panel-${s.key}`,
              'aria-labelledby': `settings-tab-${s.key}`,
              hidden: active !== s.key,
            }, s.body))),
        ]),
      h(SettingsActions, { onClose }),
    ]));
}

export function openSettingsModal(ui, ops = createSettingsOps(ui), { initialSection = null } = {}) {
  openModal((close) => h(SettingsModal, { ui, ops, onClose: close, initialSection }));
}
