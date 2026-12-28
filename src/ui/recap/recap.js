/** What happened last time, as the GM wrote it, and whether this person has read it. */
import { settingsSignal } from '../../state/signals.js';
import { STORAGE_KEYS } from '../../utils/constants.js';
import { useStorageSubscription } from '../hooks/use-storage.js';

/** An imported campaign can hold anything here, so only text counts. */
export function recapOf(settings) {
  const recap = settings?.recap;
  return recap?.text && typeof recap.text === 'string' ? recap : null;
}

/** `read` takes the recap that this person has now read. */
export function useRecap(ui) {
  const { userId = null, roomId = '' } = ui.widgetManager ?? {};
  const [seen, setSeen] = useStorageSubscription(`${STORAGE_KEYS.RECAP_SEEN}:${roomId}`, { userId });
  const recap = recapOf(settingsSignal.value);
  return {
    recap,
    unread: !!recap && seen !== String(recap.at),
    read: ({ at }) => setSeen(String(at)),
  };
}
