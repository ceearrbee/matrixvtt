/**
 * Entry points for the setup flow. The wizard
 * modal body lives in `./setup-wizard.js`; tombstone + save
 * orchestration in `./setup-tombstone.js` + `./setup-persistence.js`.
 * This file only owns the auth gate in front of the wizard.
 */

import { renderSetupWizard } from './SetupWizard.jsx';
import { showWaitingForGM } from './WelcomeModals.jsx';
import {
  tombstoneOldEntities,
  tombstoneStaleEvents,
} from './setup-tombstone.js';
import { saveInitialState } from './setup-persistence.js';
import { showErrorNotification } from '../utils/errorHandling.js';

export { tombstoneOldEntities, tombstoneStaleEvents, saveInitialState };

/** Show first-time setup wizard */
export async function showFirstTimeSetup(ui, { bypassAuthCheck = false } = {}) {
  const authOk = ui.widgetManager.userIdResolved;
  let canCreate = bypassAuthCheck;
  let readFailed = false;
  if (!canCreate) {
    try {
      canCreate = await ui.widgetManager.canEditRoomState();
    } catch (err) {
      readFailed = true;
      showErrorNotification(err);
    }
  }

  if (!canCreate) {
    let level = 0;
    // A failed read already showed its error; the waiting screen's Retry reads again.
    if (!readFailed) {
      try { level = await ui.widgetManager.getUserPowerLevel(); } catch { /* shown as 0 */ }
    }
    showWaitingForGM(ui, authOk, {
      userId: ui.widgetManager.userId,
      roomId: ui.widgetManager.roomId,
      level,
      readFailed,
    });
    return;
  }

  renderSetupWizard(ui);
}
