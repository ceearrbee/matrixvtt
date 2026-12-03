/**
 * What this browser holds for a signed-in account. Sign-out and an
 * expired OIDC session both end here, so neither leaves the old
 * account's cached timeline or unsent writes for the next one.
 */

import { clearPendingForUser } from '../state/pending-storage.js';
import { activateTokenRefresher } from '../client/token-refresh.js';
import { saveAuthSession, saveActiveRoom } from './sessionStore.js';
import { logger } from '../utils/logger.js';

export async function clearLocalSession(app) {
  const userId = app.auth?.userId ?? null;
  app.matrixVTTClient?.destroy?.();
  try {
    await app.MatrixClient?.deleteStoreData?.(userId);
  } catch (err) {
    logger.warn('local-session', `Could not delete the sync store: ${err?.message}`);
  }
  clearPendingForUser(userId);
  saveAuthSession(null);
  activateTokenRefresher(null);
  saveActiveRoom(null);
  app.auth = null;
  app.currentSession = null;
  app.resetAuth?.();
}
