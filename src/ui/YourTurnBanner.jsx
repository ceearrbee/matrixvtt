import { h } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { initiativeSignal } from '../state/signals.js';
import { showsYourTurnBanner } from './combat/your-turn.js';

// The banner leaves the DOM when the turn passes, and its button takes focus
// with it. The strip comes first, the region around it is the fallback.
function moveFocusOut(banner) {
  if (!banner?.contains(document.activeElement)) return;
  const region = banner.closest('.almanac-map, .turn-cards');
  for (const target of [region?.querySelector('.combat-init-strip'), region]) {
    target?.focus();
    if (target && document.activeElement === target) return;
  }
}

function TurnBanner({ ui, round }) {
  const rootRef = useRef(null);
  const saving = useRef(false);

  useLayoutEffect(() => {
    const banner = rootRef.current;
    return () => moveFocusOut(banner);
  }, []);

  // A second click before the first save lands would skip the next player.
  const endTurn = async () => {
    if (saving.current) return;
    saving.current = true;
    try {
      await ui.nextTurn();
    } finally {
      saving.current = false;
    }
  };

  return h('div', {
    ref: rootRef,
    class: 'map-turn-banner',
    role: 'group',
    'aria-label': 'Your turn',
    'data-your-turn-banner': '',
  }, [
    h('span', { class: 'map-turn-banner__text' }, `Round ${round || 1}: it is your turn`),
    h('button', {
      type: 'button',
      class: 'dbt dbt--sm btn-primary',
      onClick: endTurn,
    }, 'End my turn'),
  ]);
}

/**
 * Over the map while the current combatant is a token this viewer owns.
 * The GM never sees it: the GM owns unclaimed player tokens, so ownership
 * says nothing about whose turn the GM is waiting on. Turn changes already
 * reach screen readers through the announcement region, so the banner
 * carries no live role of its own. While it shows, it is the viewer's only
 * End turn control and "Your turn" label.
 *
 * @param {{ ui: any }} props
 */
export function YourTurnBanner({ ui }) {
  const init = initiativeSignal.value;
  if (!showsYourTurnBanner(ui.state, init)) return null;
  return h(TurnBanner, { ui, round: init.round });
}
