/** The request card for the story. Until its code is here, and if it cannot load, the message shows as text. */
import { useEffect, useState } from 'preact/hooks';
import { h } from 'preact';
import { logger } from '../../utils/logger.js';

let loaded = /** @type {typeof import('./RequestCard.jsx') | null} */ (null);

export function LazyRequestCard({ ui, request, fallback }) {
  const [card, setCard] = useState(() => loaded);
  useEffect(() => {
    if (card) return;
    import('./RequestCard.jsx').then((m) => { loaded = m; setCard(() => m); }, (err) => logger.warn('LogPanel', 'request card failed to load', err));
  }, []);
  return card ? h(card.RequestCard, { ui, request }) : fallback;
}
