/**
 * Runs before "Create campaign" replaces what a room holds. Entities
 * loaded here prove a campaign exists. An empty-looking room proves
 * nothing, since a failed snapshot load leaves a real campaign looking
 * empty, so the server is asked and an unreadable answer stops setup.
 */
import { confirmTyped } from '../confirm-dialogs.jsx';
import { probeRoomSnapshotState } from '../../utils/room-snapshot-probe.js';

function askTyped(message) {
  return new Promise((resolve) => {
    confirmTyped(message, 'DELETE', () => resolve(true), {
      title: 'Replace the existing campaign', confirmText: 'Replace', confirmClass: 'dbt--danger',
      onCancel: () => resolve(false),
    });
  });
}

/**
 * @param {any} ui
 * @param {number} residualCount entities already loaded in the room
 * @returns {Promise<'go' | 'cancelled' | 'unreadable'>}
 */
export async function checkBeforeReplace(ui, residualCount) {
  const existing = residualCount > 0
    ? 'present'
    : await probeRoomSnapshotState(ui.widgetManager?.getApi?.());
  if (existing === 'absent') return 'go';
  if (existing === 'unknown') return 'unreadable';

  const message = residualCount > 0
    ? 'A new campaign permanently removes everything already in this room: ' +
      `${residualCount} maps, tokens, characters, pages and other things in this campaign. ` +
      'To keep them, cancel and choose Resume this campaign.'
    : 'This room already holds a campaign that is not loaded on this page. ' +
      'A new campaign permanently removes it. To keep it, cancel and reload the page.';
  return (await askTyped(message)) ? 'go' : 'cancelled';
}

export const UNREADABLE_ROOM_MESSAGE =
  'Could not check whether this room already holds a campaign, so nothing was changed. ' +
  'Check your connection and try again.';
