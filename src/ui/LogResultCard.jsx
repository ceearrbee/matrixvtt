/**
 * One combat result as a card: who did what to whom and what it cost.
 * `text` comes from describeCard and goes in as text, never as markup.
 */

import { h } from 'preact';
import { useState } from 'preact/hooks';
import { LogKindIcon } from './LogKindIcon.jsx';
import { ACTION_TYPES, LOG_KINDS } from '../utils/constants.js';
import { landDamage } from './attack-modal.js';

/** Someone else's hit from this session, whose damage nobody has applied. The attacker's own dialog has a button for it. */
function waitsForGM(ui, card) {
  return card.type === ACTION_TYPES.ATTACK && card.delta < 0 && !card.applied && card.entry.live && ui.state.isGM()
    && card.entry.sender !== ui.widgetManager?.userId && ui.state.tokens.has(card.targetId);
}

function ApplyButton({ ui, card }) {
  const [busy, setBusy] = useState(false);
  const apply = async () => {
    setBusy(true);
    const landed = await landDamage(ui, card.targetId, -card.delta, { action_id: card.actionId, actor_token_id: card.actorId });
    // After it landed, the button waits for the room to say so.
    if (!landed) setBusy(false);
  };
  return h('button', { type: 'button', class: 'dbt dbt--sm log-result-card__apply', disabled: busy, onClick: apply },
    `Apply ${-card.delta} damage to ${ui.state.tokens.get(card.targetId).name}`);
}

/**
 * @param {{ ui: any, card: Record<string, any>, text: { lead: string, detail: string } }} props
 */
export function LogResultCard({ ui, card, text }) {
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
    waitsForGM(ui, card) && h(ApplyButton, { ui, card }),
  ]);
}
