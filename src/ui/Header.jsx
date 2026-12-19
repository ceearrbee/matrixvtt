/**
 * Top-of-shell banner with three zones:
 *   __left   session title + combat subtitle + mobile channels-drawer toggle
 *   __right  live controls: presence, GM Create new, sync, leave.
 *
 * Global utilities (Settings / Maps / Feedback / ...) live in the
 * consolidated lower-left menu (GlobalMenu), not here.
 *
 * The table phase (narrative/combat) is not a header control - combat is
 * auto-driven by initiative and layers tools over the always-present
 * map+chat. The subtitle is the single phase status surface.
 *
 * Lives as a sibling of `.shell` inside `.vt-root` so the center
 * phase status has room to breathe and the chat column doesn't share
 * vertical space with the title bar. Mobile drawer toggles render here
 * (left and right) instead of in their own row inside the chat column.
 */

import { h } from 'preact';
import { useCallback } from 'preact/hooks';
import { VTT_EVENTS, UI_MODES } from '../utils/constants.js';
import { labelFor } from './mode-registry.js';
import { syncOkSignal, tablePhaseSignal, queueCountSignal, layoutModeSignal } from '../state/ui-signals.js';
import { LAYOUT_MODES } from '../utils/constants.js';
import { syncChipText } from './sync-chip.js';
import {
  settingsSignal, initiativeSignal, roomMembersSignal, roomAccessSignal,
} from '../state/signals.js';
import { isPublicJoinRule } from '../utils/room-access.js';
import { openSettingsModal } from './Settings.jsx';
import { CampaignsIcon, PlusIcon, MenuIcon, DotIcon, RefreshIcon, PanelIcon } from './icons/index.jsx';
import { openNewMenu } from './NewEntityMenu.jsx';
import { setPhase } from './ui-mode.js';
import { PresenceBadge } from './PresenceBadge.jsx';
import { ClockList } from './clocks/ClockList.jsx';

export function Header({
  ui,
  channelsOpen = false, sheetOpen = false,
  onToggleChannels = null, onToggleSheet = null,
}) {
  settingsSignal.value; initiativeSignal.value; roomMembersSignal.value;
  const phase = tablePhaseSignal.value;
  // Icon layout drops the text labels on the icon-bearing header controls
  // (sync, Rooms); their title tooltip + aria-label carry the name.
  const iconMode = layoutModeSignal.value === LAYOUT_MODES.ICON;
  const isGM = !!ui?.state?.isGM?.();
  const sheetToggleLabel = labelFor(phase).label;
  const { name } = ui.state.settings;
  const { active, round, current_index, order } = ui.state.initiative;

  // Single status surface for the table phase (the old center pill
  // duplicated this). Non-possessive actor name so it localizes.
  const subtitle = active && order?.length > 0
    ? `Round ${round} · ${order[current_index]?.name || '-'}`
    : phase === UI_MODES.COMBAT ? 'Combat ready' : 'No combat';
  const title = name || '';
  const isPublic = isPublicJoinRule(roomAccessSignal.value.joinRule);

  const returnToRooms = useCallback(
    () => window.dispatchEvent(new CustomEvent(VTT_EVENTS.RETURN_TO_ROOMS)),
    [],
  );

  return h('header', { class: 'vtt-header', role: 'banner' }, [
    h('div', { class: 'vtt-header__left' }, [
      onToggleChannels && h('button', {
        type: 'button',
        class: 'shell__mobile-toggle shell__mobile-toggle--channels',
        'aria-label': channelsOpen ? 'Close channels' : 'Open channels',
        'aria-expanded': String(channelsOpen),
        'aria-controls': 'shell-channels-drawer',
        onClick: onToggleChannels,
      }, h(MenuIcon, {})),
      h('div', { class: 'vtt-header__titles' }, [
        h('h1', { class: 'vtt-header__title' }, title),
        h('span', { class: `vtt-header__subtitle${subtitle === 'No combat' ? ' vtt-header__subtitle--idle' : ''}` }, subtitle),
      ]),
      h(ClockList, { key: 'clocks' }),
      (active || phase === UI_MODES.COMBAT) && h('button', {
        type: 'button',
        class: 'dbt dbt--sm vtt-header__phase-toggle',
        id: 'phase-toggle-btn',
        title: phase === UI_MODES.COMBAT ? 'Switch to narrative layout' : 'Switch to combat layout',
        onClick: () => setPhase(
          ui.widgetManager?.userId,
          ui.widgetManager?.roomId,
          phase === UI_MODES.COMBAT ? UI_MODES.NARRATIVE : UI_MODES.COMBAT,
          { manual: true },
        ),
      }, phase === UI_MODES.COMBAT ? 'Narrative view' : 'Combat view'),
      isPublic && h('span', {
        class: 'room-access',
        title: 'Anyone can join this room and read everything in it.',
      }, 'Public room'),
    ]),
    h('div', { class: 'vtt-header__right' }, [
      h(PresenceBadge, { ui, isGM }),
      isGM && h('button', {
        type: 'button',
        class: 'dbt',
        id: 'new-entity-btn',
        title: 'Create new (character, NPC, item, spell, map, scene, handout...)',
        'aria-label': 'Create new',
        onClick: () => openNewMenu(ui),
      }, [
        h(PlusIcon, {}),
        !iconMode && h('span', { class: 'dbt__label' }, ' New'),
      ]),
      (() => {
        // Read .value here so both signals subscribe this component.
        const ok = syncOkSignal.value;
        const queued = queueCountSignal.value;
        const label = syncChipText(ok, queued);
        return h('button', {
          type: 'button',
          class: `dbt ${ok ? 'dbt--active' : 'dbt--warning'}`,
          'data-sync-status': true,
          title: 'Connection status - click for sync details',
          'aria-label': `Connection status: ${label}. Open sync details.`,
          onClick: () => openSettingsModal(ui, undefined, { initialSection: 'about' }),
        }, [
          h('span', { 'aria-hidden': 'true' }, ok ? h(DotIcon, {}) : h(RefreshIcon, {})),
          !iconMode && h('span', { class: 'dbt__label' }, ` ${label}`),
        ]);
      })(),
      ui.widgetManager?.canLeave && h('button', {
        type: 'button',
        class: 'dbt',
        id: 'back-to-rooms-btn-header',
        title: 'Return to campaigns',
        'aria-label': 'Return to campaigns',
        onClick: returnToRooms,
      }, [h(CampaignsIcon, {}), !iconMode && h('span', { class: 'dbt__label' }, ' Campaigns')]),
      h('button', {
        type: 'button',
        class: 'tb-btn',
        'aria-label': 'Keyboard shortcuts',
        title: 'Keyboard shortcuts (?)',
        onClick: () => {
          if (typeof ui?.['showKeyboardHelp'] === 'function') ui['showKeyboardHelp']({ isGM });
          else import('./keyboard-help.js').then((m) => m.showKeyboardHelp({ isGM }));
        },
      }, '?'),
      onToggleSheet && h('button', {
        type: 'button',
        class: 'shell__mobile-toggle shell__mobile-toggle--sheet',
        'aria-label': sheetOpen ? `Close ${sheetToggleLabel.toLowerCase()} panel` : `Open ${sheetToggleLabel.toLowerCase()} panel`,
        'aria-expanded': String(sheetOpen),
        'aria-controls': 'shell-sheet-drawer',
        onClick: onToggleSheet,
      }, [
        // Icon stands in for the label on mobile (CSS hides the word) so the
        // header can't overflow; the accessible name still carries intent.
        h('span', { class: 'shell__mobile-toggle__icon', 'aria-hidden': 'true' }, h(PanelIcon, {})),
        h('span', { class: 'shell__mobile-toggle__label' }, sheetToggleLabel),
      ]),
    ]),
  ]);
}
