/**
 * The plate in the corner: campaign name, the connection, and the menu that
 * holds who is here and what Classic keeps in its header and left rail.
 */
import { h } from 'preact';
import { useCallback, useRef, useState } from 'preact/hooks';
import { VTT_EVENTS } from '../../utils/constants.js';
import { isPublicJoinRule } from '../../utils/room-access.js';
import { settingsSignal, roomMembersSignal, roomAccessSignal } from '../../state/signals.js';
import { syncOkSignal, queueCountSignal } from '../../state/ui-signals.js';
import { notificationHistorySignal, lastSeenTsSignal, unreadCount } from '../../state/notification-history.js';
import { PresenceBadge } from '../PresenceBadge.jsx';
import { GlobalMenu } from '../GlobalMenu.jsx';
import { FloatingPopup } from '../popups/FloatingPopup.jsx';
import { openNewMenu } from '../NewEntityMenu.jsx';
import { openSettingsModal } from '../Settings.jsx';
import { syncChipText } from '../sync-chip.js';
import { ClockList } from '../clocks/ClockList.jsx';

function CampaignMenu({ ui, isGM, onClose }) {
  const row = (label, run) => h('button', {
    key: label, type: 'button', class: 'global-menu__item dbt dbt--sm',
    onClick: () => { onClose(); run(); },
  }, label);
  return h('div', { class: 'campaign-menu' }, [
    isGM && row('Create new', () => openNewMenu(ui)),
    ui.widgetManager?.canLeave && row('Switch campaign',
      () => window.dispatchEvent(new CustomEvent(VTT_EVENTS.RETURN_TO_ROOMS))),
    row('Keyboard shortcuts', () => { void import('../keyboard-help.js').then((m) => m.showKeyboardHelp({ isGM })); }),
    h(PresenceBadge, { ui, isGM, onAction: onClose, key: 'presence' }),
    h(GlobalMenu, { ui, onSelect: onClose, key: 'global' }),
  ]);
}

function ConnectionButton({ ui }) {
  const ok = syncOkSignal.value;
  const label = syncChipText(ok, queueCountSignal.value);
  return h('button', {
    type: 'button',
    class: 'campaign-plate__sync',
    'data-sync-status': true,
    'data-ok': String(ok),
    title: 'Connection status - click for sync details',
    'aria-label': `Connection status: ${label}. Open sync details.`,
    onClick: () => openSettingsModal(ui, undefined, { initialSection: 'about' }),
  }, ok ? h('span', { class: 'campaign-plate__sync-label', 'aria-hidden': 'true' }, '✓') : label);
}

export function CampaignPlate({ ui }) {
  settingsSignal.value; roomMembersSignal.value;
  const [open, setOpen] = useState(false);
  const plateRef = useRef(/** @type {HTMLElement | null} */ (null));
  const close = useCallback(() => setOpen(false), []);
  const isGM = ui.state.isGM();
  const name = ui.state.settings?.name || 'Campaign';
  const unread = unreadCount(notificationHistorySignal.value, lastSeenTsSignal.value);

  return h('header', { ref: plateRef, class: 'campaign-plate table-paper', 'data-tour': 'plate' }, [
    h('h1', { class: 'campaign-plate__title', key: 'title' }, h('button', {
      type: 'button',
      class: 'campaign-plate__name',
      'aria-label': unread ? `${name}, menu, ${unread} unread notifications` : `${name}, menu`,
      'aria-haspopup': 'dialog',
      'aria-expanded': String(open),
      // The popup closes on any press outside it; without this the press
      // closes it and the click opens it again.
      onMouseDown: (e) => e.stopPropagation(),
      onClick: () => setOpen((v) => !v),
    }, [
      h('span', { class: 'campaign-plate__text' }, name),
      unread > 0 && h('span', { class: 'menu-badge', 'aria-hidden': 'true' }, String(unread)),
    ])),
    h(ConnectionButton, { ui, key: 'sync' }),
    isPublicJoinRule(roomAccessSignal.value.joinRule) && h('span', {
      class: 'room-access', key: 'public', title: 'Anyone can join this room and read everything in it.',
    }, 'Public room'),
    h(ClockList, { key: 'clocks' }),
    open && h(FloatingPopup, {
      open, name: 'campaign', title: 'Menu', onClose: close, anchorRef: plateRef, placement: 'bottom-start', anchorGap: 0, key: 'menu',
    }, h(CampaignMenu, { ui, isGM, onClose: close })),
  ]);
}
