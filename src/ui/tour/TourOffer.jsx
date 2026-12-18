/**
 * One-row offer to take the tour, shown in a room with a campaign. Either
 * answer is stored per user, so it is asked once.
 */
import { h } from 'preact';
import { useEffect } from 'preact/hooks';
import { settingsSignal } from '../../state/signals.js';
import { STORAGE_KEYS } from '../../utils/constants.js';
import { useStorageSubscription } from '../hooks/use-storage.js';
import { tourRunningSignal, tourOfferOwed, startTour } from './tour-state.js';
import { focusMainRegion } from './tour-focus.js';

/** [seen, setSeen] for this user; every consumer stays in step. */
export function useTourSeen(userId) {
  return useStorageSubscription(STORAGE_KEYS.TOUR_SEEN, {
    userId,
    parse: (raw) => raw === '1',
    serialize: (value) => (value ? '1' : '0'),
  });
}

export function TourOffer({ ui, show = true }) {
  const userId = ui.widgetManager?.userId ?? null;
  const [seen, setSeen] = useTourSeen(userId);
  settingsSignal.value;
  const running = tourRunningSignal.value;

  // A tour started from the menu answers the offer too.
  useEffect(() => {
    if (running && !seen) setSeen(true);
  }, [running, seen]);

  if (!show || !tourOfferOwed({ ui, seen })) return null;

  return h('section', { class: 'tour-offer', 'aria-label': 'Tour offer' }, [
    h('p', { class: 'tour-offer__text' },
      'Take a short tour? It points out the map, chat and dice. You can find it later under Help in the menu.'),
    h('button', {
      type: 'button',
      class: 'dbt dbt--sm btn-primary',
      onClick: () => { setSeen(true); startTour(); },
    }, 'Start tour'),
    h('button', {
      type: 'button',
      class: 'dbt dbt--sm',
      onClick: () => { setSeen(true); focusMainRegion(); },
    }, 'Not now'),
  ]);
}
