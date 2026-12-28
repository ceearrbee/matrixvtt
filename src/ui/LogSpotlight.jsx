import { h } from 'preact';
import { latestActionSignal } from '../state/ui-signals.js';
import { describeCard, cardNames } from './log-action-cards.js';
import { LogResultCard } from './LogResultCard.jsx';

/**
 * The newest live combat result, pinned under the feed, by the message box, at a larger size.
 * Combat announcements already reach screen readers through the live
 * region, so this group carries no live role of its own. Every viewer
 * can dismiss it; the dismissal is local to this client.
 *
 * @param {{ ui: any }} props
 */
export function LogSpotlight({ ui }) {
  const card = latestActionSignal.value;
  if (!card) return null;
  const text = describeCard(card, cardNames(ui, card));
  if (!text) return null;

  // The button unmounts with the card, so focus goes to the feed.
  const dismiss = (ev) => {
    const feed = ev.currentTarget.closest('.log-panel')?.querySelector('.log-panel__feed');
    latestActionSignal.value = null;
    feed?.focus();
  };

  return h('div', {
    class: 'log-spotlight',
    role: 'group',
    'aria-label': 'Latest action',
  }, [
    h(LogResultCard, { ui, card, text }),
    h('button', {
      type: 'button',
      class: 'dbt dbt--sm',
      'aria-label': 'Dismiss latest action',
      onClick: dismiss,
    }, 'Dismiss'),
  ]);
}
