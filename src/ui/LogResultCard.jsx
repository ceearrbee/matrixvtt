/**
 * One combat result as a card: who did what to whom and what it cost.
 * `text` comes from describeCard and goes in as text, never as markup.
 */

import { h } from 'preact';
import { LogKindIcon } from './LogKindIcon.jsx';
import { LOG_KINDS } from '../utils/constants.js';

/**
 * @param {{ card: Record<string, any>, text: { lead: string, detail: string } }} props
 */
export function LogResultCard({ card, text }) {
  return h('div', {
    class: 'log-result-card',
    'data-action-id': card.actionId,
    'data-event-id': card.entry.eventId ?? undefined,
  }, [
    h(LogKindIcon, { kind: LOG_KINDS.COMBAT }),
    h('span', { class: 'log-result-card__text' }, [
      h('span', { class: 'log-result-card__lead' }, text.lead),
      text.detail && h('span', { class: 'log-result-card__detail' }, `: ${text.detail}`),
    ]),
    h('span', { class: 'log-ts' }, card.entry.ts),
  ]);
}
