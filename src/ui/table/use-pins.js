/** The cards this player keeps in hand, by character. */
import { STORAGE_KEYS } from '../../utils/constants.js';
import { useStorageSubscription } from '../hooks/use-storage.js';

const parsePins = (raw) => {
  const ids = JSON.parse(raw ?? '[]');
  return Array.isArray(ids) ? ids : [];
};

/** @returns {[string[], (ids: string[]) => void]} */
export const usePins = (ui, entity) => useStorageSubscription(`${STORAGE_KEYS.HAND}:${entity?.id}`, {
  parse: parsePins, serialize: JSON.stringify, userId: ui.widgetManager?.userId,
});
