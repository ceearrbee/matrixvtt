/**
 * The single source of truth for the global
 * actions menu (opened from the lower-left ☰). Pure: returns an ordered
 * list of { key, group, label, danger?, action } so it can be
 * unit-tested without a DOM. Each action delegates to an existing
 * exported handler; no action logic is duplicated here.
 *
 * `group` renders as a section heading, the way NewEntityMenu already
 * groups. Fifteen flat rows read as a wall; labelled sections read
 * as a menu.
 *
 * Three rows are deliberately absent. Theme was a blind cycler stepping
 * through five themes with no preview, duplicating the labelled select
 * in Settings > Appearance. Toggle debug bar is a diagnostic and lives
 * in Settings > About with the other diagnostics. Keyboard shortcuts
 * opens from the header "?" and the palette. "More" is the last group
 * and Leave sits in Campaign, so it is never drawn under More.
 */

import { VTT_EVENTS, ACTION_TYPES } from '../utils/constants.js';
import { pauseSignal } from '../state/ui-signals.js';
import { sendPause } from './pause.js';
import { openPopup } from '../state/popup-signals.js';
import { showCommandPalette } from './command-palette.js';
import { showInvitePlayerModal } from './InvitePlayerModal.jsx';
import { openGMPanelModal } from './GMTab.jsx';
import { installAvailable, promptInstall } from './pwa/install.js';
import { libraryAvailable, openLibraryBrowser } from './library/open-library.js';
import { docsHref } from '../utils/docs-link.js';
import { isNextStepsDismissed, showNextStepsAgain } from './next-steps-session.js';
import { openGuide } from './guide-state.js';
import { tableLookOn } from './look.js';
import { recapOf } from './recap/recap.js';
import { startTour } from './tour/tour-state.js';

const MENU_GROUPS = Object.freeze({
  SAFETY: 'Safety',
  STORY: 'Story',
  TABLE: 'Campaign',
  CHAT: 'Conversation',
  HELP: 'Help',
  MORE: 'More',
});

/** @typedef {{ key: string, group: string, label: string, title?: string, note?: string, danger?: boolean, action: () => void }} GlobalMenuItem */

/** Anyone may pause. While paused, only the GM has an item: Resume. */
function pauseItems(ui, isGM) {
  const { paused } = pauseSignal.value;
  if (paused && !isGM) return [];
  return [paused
    ? { key: 'pause', group: MENU_GROUPS.SAFETY, label: 'Resume the game', action: () => sendPause(ui, ACTION_TYPES.RESUME) }
    : {
        key: 'pause', group: MENU_GROUPS.SAFETY, label: 'Pause the game',
        note: "Everyone sees that someone paused. The app shows no name, but the room's raw history keeps who sent it.",
        action: () => sendPause(ui, ACTION_TYPES.PAUSE),
      }];
}

/** @returns {GlobalMenuItem[]} */
export function buildGlobalMenuItems(ui, { isGM, canLeave }) {
  /** @type {GlobalMenuItem[]} */
  const items = [
    ...pauseItems(ui, isGM),
    ...(recapOf(ui.state?.settings) ? [{ key: 'recap', group: MENU_GROUPS.STORY, label: 'Last time', action: () => ui.openRecap() }] : []),
    ...(isGM ? [{ key: 'write-recap', group: MENU_GROUPS.STORY, label: 'Write what happened', action: () => ui.writeRecap() }] : []),
    { key: 'settings', group: MENU_GROUPS.TABLE, label: 'Settings', action: () => ui.openSettings?.() },
  ];
  if (isGM) {
    items.push(
      { key: 'invite', group: MENU_GROUPS.TABLE, label: 'Invite players', action: () => showInvitePlayerModal(ui) },
      { key: 'maps', group: MENU_GROUPS.TABLE, label: 'Maps manager', action: () => ui.openMapsPanel?.() },
      { key: 'gm-tools', group: MENU_GROUPS.TABLE, label: 'GM tools', action: () => openGMPanelModal(ui) },
    );
  }
  if (libraryAvailable(ui)) {
    items.push({ key: 'library', group: MENU_GROUPS.TABLE, label: 'Content library', action: () => openLibraryBrowser(ui) });
  }
  if (canLeave) {
    items.push({
      key: 'leave',
      group: MENU_GROUPS.TABLE,
      label: 'Leave campaign',
      danger: true,
      // The confirmation lives in session.leaveRoom, which every
      // LEAVE_ROOM dispatch funnels through - no wrapper dialog here.
      action: () => window.dispatchEvent(new CustomEvent(VTT_EVENTS.LEAVE_ROOM)),
    });
  }
  items.push(
    { key: 'notifications', group: MENU_GROUPS.CHAT, label: 'Notifications', action: () => openPopup('notifications') },
    ...(tableLookOn() ? [{ key: 'guide', group: MENU_GROUPS.HELP, label: 'Guide', action: openGuide }] : []),
    { key: 'feedback', group: MENU_GROUPS.HELP, label: 'Send feedback', action: () => ui.showFeedback() },
    { key: 'take-tour', group: MENU_GROUPS.HELP, label: 'Take the tour', action: () => startTour() },
  );
  const userId = ui.widgetManager?.userId;
  // Table shows no checklist to bring back.
  if (!tableLookOn() && isNextStepsDismissed(userId)) {
    items.push({
      key: 'next-steps', group: MENU_GROUPS.HELP, label: 'Show next steps',
      action: () => showNextStepsAgain(userId),
    });
  }
  if (installAvailable()) {
    items.push({
      key: 'install', group: MENU_GROUPS.MORE, label: 'Install as an app',
      title: 'Keep MatrixVTT in your launcher and open it without a browser tab',
      action: () => { void promptInstall(); },
    });
  }
  items.push(
    { key: 'palette', group: MENU_GROUPS.MORE, label: 'Search or run a command', action: () => showCommandPalette(ui) },
    {
      key: 'docs',
      group: MENU_GROUPS.MORE,
      label: 'Documentation',
      action: () => (ui.win ?? window).open(docsHref(), '_blank', 'noopener'),
    },
  );
  return items;
}
