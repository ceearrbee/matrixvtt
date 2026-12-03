/**
 * Per-token history for the sheet's "Recent" section. It reads the log items
 * the client already holds (cards and action rows from mergeActionCards), so
 * it shows only what the payloads carry: a player never sees a defense value
 * or HP number the announcement left out. Pure helpers, no DOM.
 */

import { describeCard } from './log-action-cards.js';
import { unesc } from '../utils/domHelpers.js';

export const HISTORY_LIMIT = 10;

function sides(item) {
  if (item.kind === 'card') return [item.actorId, item.targetId];
  if (item.kind === 'action') return [item.entry.action.actor_token_id, item.entry.action.target_token_id];
  return [];
}

/**
 * The newest items where the token acts or is the target. Items are
 * newest-first, as the log builds them, and keep that order.
 * @param {Array<Record<string, any>>|undefined} items
 * @param {string|null|undefined} tokenId
 */
export function historyForToken(items, tokenId) {
  if (!tokenId || !Array.isArray(items)) return [];
  const out = [];
  for (const item of items) {
    if (!sides(item).includes(tokenId)) continue;
    out.push(item);
    if (out.length === HISTORY_LIMIT) break;
  }
  return out;
}

/**
 * One history line as `{ key, lead, detail, ts }`. A card that cannot be
 * described (a token was deleted) and a plain action row show the original
 * message text.
 * @param {Record<string, any>} item
 * @param {{ actorName: string|null, targetName: string|null, hpLabel: string }} names
 */
export function describeHistoryItem(item, names) {
  const isCard = item.kind === 'card';
  const key = isCard ? item.actionId : item.entry.action.action_id;
  const sentence = isCard ? describeCard(item, names) : null;
  return {
    key,
    lead: sentence ? sentence.lead : unesc(item.entry.text),
    detail: sentence ? sentence.detail : '',
    ts: item.entry.ts,
  };
}

/**
 * The token a sheet's history is read for: the selected token when it
 * belongs to the sheet, else the first token that carries the sheet.
 * @param {Map<string, any>|undefined} tokens
 * @param {string} sheetId
 * @param {string|null|undefined} selectedTokenId
 */
export function tokenIdForSheet(tokens, sheetId, selectedTokenId) {
  if (!tokens) return null;
  if (selectedTokenId && tokens.get(selectedTokenId)?.sheet_id === sheetId) return selectedTokenId;
  for (const [id, token] of tokens) {
    if (token.sheet_id === sheetId) return id;
  }
  return null;
}
