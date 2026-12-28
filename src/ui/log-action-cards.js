/**
 * Result cards for the log. An attack and the damage it caused arrive as two
 * announcements that share an `action_id`; the log shows them as one card.
 * Pure helpers, no DOM: names come in as arguments so tests need no state.
 */

import { ACTION_TYPES, ATTACK_OUTCOMES } from '../utils/constants.js';
import { hitPointsLabel } from '../state/rulesets.js';

const CARD_TYPES = new Set([ACTION_TYPES.ATTACK, ACTION_TYPES.DAMAGE, ACTION_TYPES.HEAL]);

const OUTCOME_WORDS = {
  [ATTACK_OUTCOMES.HIT]: 'hit',
  [ATTACK_OUTCOMES.MISS]: 'miss',
  [ATTACK_OUTCOMES.CRIT]: 'critical hit',
  [ATTACK_OUTCOMES.FUMBLE]: 'fumble',
};

function isCardItem(item) {
  return item.kind === 'action' && CARD_TYPES.has(item.entry.action.type);
}

// Damage clamps at 0 and healing at max, so the old value is only known
// when the new one is strictly inside that range.
function hpBefore(delta, hp) {
  if (delta == null || !hp) return undefined;
  if (delta < 0 && hp.after <= 0) return undefined;
  if (delta > 0 && hp.after >= hp.max) return undefined;
  return hp.after - delta;
}

function buildCard(actionId, entries, applied) {
  /** @type {Record<string, any>} */
  const card = { kind: 'card', actionId, type: ACTION_TYPES.DAMAGE, entries, entry: entries[0], applied };
  let hp;
  for (const { action } of entries) {
    if (action.type === ACTION_TYPES.ATTACK) card.type = ACTION_TYPES.ATTACK;
    else if (card.type !== ACTION_TYPES.ATTACK) card.type = action.type;
    if (action.actor_token_id) card.actorId = action.actor_token_id;
    if (action.target_token_id) card.targetId = action.target_token_id;
    if (action.roll) card.roll = action.roll.total;
    if (action.outcome) card.outcome = action.outcome;
    if (action.delta != null) card.delta = action.delta;
    if (action.effect) card.effect = action.effect;
    if (action.hp) hp = action.hp;
  }
  if (hp) {
    card.hpAfter = hp.after;
    card.hpMax = hp.max;
    card.hpBefore = hpBefore(card.delta, hp);
  }
  return card;
}

/**
 * Fold entries that share an `action_id` into one card item. The card sits
 * where its oldest entry was, so an attack stays in the turn it happened in
 * even when the damage is applied later. Only entries from the oldest
 * entry's sender join the card; a same-id entry from anyone else stays a
 * plain row. Items are newest-first.
 * @param {Array<Record<string, any>>} items
 */
export function mergeActionCards(items) {
  const cards = new Map();
  const outsiders = new Set();
  // The damage of an attack counts as applied whoever applied it, also by
  // hand: a later hit on the same target for the same amount.
  const applied = new Set();
  const hits = [];
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (!isCardItem(item)) continue;
    const { action_id: id, type, target_token_id: target, delta } = item.entry.action;
    const card = cards.get(id);
    if (type === ACTION_TYPES.ATTACK && delta < 0) hits.push({ id, target, delta });
    if (type === ACTION_TYPES.DAMAGE && delta != null) {
      const byHand = !card && hits.find((hit) => !applied.has(hit.id) && hit.target === target && hit.delta === delta);
      applied.add(byHand ? byHand.id : id);
    }
    if (!card) cards.set(id, { sender: item.entry.sender, entries: [item.entry], at: i });
    else if (card.sender === item.entry.sender) card.entries.push(item.entry);
    else outsiders.add(item);
  }

  const out = [];
  items.forEach((item, i) => {
    if (!isCardItem(item) || outsiders.has(item)) {
      out.push(item);
      return;
    }
    const id = item.entry.action.action_id;
    const card = cards.get(id);
    if (card.at === i) out.push(buildCard(id, card.entries, applied.has(id)));
  });
  return out;
}

function tokenName(ui, id) {
  return (id && ui.state?.tokens?.get?.(id)?.name) || null;
}

/**
 * The names and damage-track label a card sentence needs, read from room
 * state. The label comes from the active ruleset.
 */
export function cardNames(ui, card) {
  return {
    actorName: tokenName(ui, card.actorId),
    targetName: tokenName(ui, card.targetId),
    hpLabel: hitPointsLabel(ui.state?.settings?.systemConfig),
  };
}

function attackDetail(card) {
  const parts = [];
  if (card.roll != null) parts.push(String(card.roll));
  if (card.outcome) parts.push(OUTCOME_WORDS[card.outcome]);
  if (card.delta < 0) parts.push(`${-card.delta} damage`);
  if (card.effect) parts.push(card.effect);
  return parts;
}

function hitPointsPart(card, hpLabel) {
  if (card.hpAfter == null) return [];
  if (card.hpBefore != null) return [`${card.hpBefore} to ${card.hpAfter} ${hpLabel}`];
  return [`${card.hpAfter}/${card.hpMax} ${hpLabel}`];
}

/**
 * The sentence for a card as `{ lead, detail }`, or null when the names or
 * amounts it needs are missing, so the caller shows the original message.
 * @param {Record<string, any>} card
 * @param {{ actorName: string|null, targetName: string|null, hpLabel: string }} names
 */
export function describeCard(card, { actorName, targetName, hpLabel }) {
  if (!targetName) return null;
  if (card.type === ACTION_TYPES.ATTACK) {
    if (!actorName) return null;
    const detail = [...attackDetail(card), ...hitPointsPart(card, hpLabel)];
    return { lead: `${actorName} attacks ${targetName}`, detail: detail.join(', ') };
  }
  if (card.delta == null) return null;
  const lead = card.type === ACTION_TYPES.HEAL
    ? `${targetName} regains ${card.delta} ${hpLabel}`
    : `${targetName} takes ${-card.delta} damage`;
  return { lead, detail: hitPointsPart(card, hpLabel).join(', ') };
}
