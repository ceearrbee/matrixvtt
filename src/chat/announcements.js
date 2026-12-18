/**
 * Outbound chat messages: damage/heal/combat/map
 * announcements, dice-roll results, and arbitrary GM messages.
 *
 * Every helper defers the actual Matrix send to `chat._send(body)`
 * so tests can spy on one method, and so the try/catch around
 * `sendRoomEvent` lives in one place (on the integrator class).
 *
 * Every announce helper resolves to true only when the event was sent, so a
 * caller can keep a local log row otherwise. Combat helpers attach a
 * `vtt_action` payload and still send it when the chat line is off.
 */

import { VTT_ACTION_FIELD, ACTION_TYPES, EVENT_TYPES } from '../utils/constants.js';
import { buildCombatAction, hitPoints } from './vtt-action.js';
import { isTokenAnnounceable } from '../state/reader.js';

function _shouldAnnounce(chat) {
  return chat.state.settings?.performance?.enable_chat_announcements !== false;
}

// `kind` is a key of chat.announcements: damage, combat or mapChanges.
function _enabled(chat, kind) {
  return _shouldAnnounce(chat) && Boolean(chat.announcements[kind]);
}

// With the chat line off, the action still goes out as an action event, which
// MatrixVTT logs and floats and other Matrix clients do not display.
function _sendAction(chat, kind, body, extra) {
  if (_enabled(chat, kind)) return chat._send(body, extra);
  return chat._send(body, extra, EVENT_TYPES.ACTION_EVENT);
}

function _actionExtra(chat, type, fields) {
  return { [VTT_ACTION_FIELD]: buildCombatAction(chat.state, type, fields) };
}

function _mirrorToLiveRegion(message, assertive = false) {
  const id = assertive ? 'vtt-sr-critical' : 'vtt-sr-announcements';
  const region = typeof document !== 'undefined' ? document.getElementById(id) : null;
  if (region) region.textContent = message;
}

export async function postDiceRollToChat(chat, rollData) {
  const { expression, results, modifiers, total, label, text } = rollData;

  const character = chat.state.getCurrentCharacter?.();
  const speaker = character
    ? character.name
    : (chat.clientManager.userId?.split(':')[0]?.substring(1) || 'Unknown');

  const rollsStr = results.join(', ');
  const modifierStr = modifiers >= 0 ? `+${modifiers}` : `${modifiers}`;
  const resultStr = modifiers !== 0
    ? `**${total}** (${rollsStr} ${modifierStr})`
    : `**${total}** (${rollsStr})`;

  const labelPart = label ? ` [${label}]` : '';
  const body = `${speaker} rolled ${expression}${labelPart}: ${resultStr}${text ? `. ${text}` : ''}`;
  const tokenId = chat.state.selectedToken;
  const action = _actionExtra(chat, ACTION_TYPES.ROLL, {
    roll: Number.isFinite(total) ? { total } : undefined,
    actor_token_id: chat.state.tokens?.has?.(tokenId) ? tokenId : undefined,
  });
  if (rollData.visibility === 'gm-room') {
    await chat._sendToGmRoom(body, { vtt_visibility: 'gm', vtt_gm_room: true, ...action });
    return;
  }
  const visibility = rollData.visibility === 'hidden' ? { vtt_visibility: 'gm' } : {};
  await chat._send(body, { ...visibility, ...action });
}

/** @typedef {{ showHp?: boolean, action?: Record<string, any> }} HpAnnounceOptions */

// No token id names no token. An id that finds no token is one this client never received.
function mayName(chat, tokenId) {
  return !tokenId || isTokenAnnounceable(chat.state, chat.state.tokens?.get?.(tokenId));
}

async function _announceHpChange(chat, type, delta, newHp, maxHp, options, sentence) {
  const { showHp = true, action } = options ?? /** @type {HpAnnounceOptions} */ ({});
  // Even the quiet action event names the token, so a hidden one is not sent.
  if (!mayName(chat, action?.target_token_id)) return false;
  const hp = hitPoints(showHp, newHp, maxHp);
  const hpPart = hp ? ` (${newHp}/${maxHp} HP)` : '';
  const extra = _actionExtra(chat, type, { ...action, delta, hp });
  return (await _sendAction(chat, 'damage', sentence(hpPart), extra)) === true;
}

export function announceDamage(chat, tokenName, damage, newHp, maxHp, options) {
  return _announceHpChange(chat, ACTION_TYPES.DAMAGE, -damage, newHp, maxHp, options,
    (hpPart) => `**${tokenName}** takes ${damage} damage${hpPart}.`);
}

export function announceHeal(chat, tokenName, heal, newHp, maxHp, options) {
  return _announceHpChange(chat, ACTION_TYPES.HEAL, heal, newHp, maxHp, options,
    (hpPart) => `**${tokenName}** heals ${heal} HP${hpPart}.`);
}

export async function announceCombat(chat, message, actionType) {
  if (!actionType) return _enabled(chat, 'combat') && (await chat._send(message)) === true;
  return (await _sendAction(chat, 'combat', message, _actionExtra(chat, actionType, {}))) === true;
}

export async function announceMapChange(chat, mapName) {
  if (!_enabled(chat, 'mapChanges')) return false;
  return (await chat._send(`The GM opened the map **${mapName}**.`)) === true;
}

export async function announceInitiativeOrder(chat, order) {
  if (!_enabled(chat, 'combat') || !Array.isArray(order)) return false;
  const visibleOrder = order.filter((entry) => mayName(chat, entry?.token_id));
  if (order.length > 0 && visibleOrder.length === 0) return false;
  const orderList = visibleOrder
    .map((entry, i) => `${i + 1}. ${entry.name ?? '?'} (${entry.initiative ?? '?'})`)
    .join('\n');
  return (await chat._send(`**Initiative order**\n${orderList}`)) === true;
}

export async function announceTurn(chat, round, name, tokenId) {
  const extra = _actionExtra(chat, ACTION_TYPES.TURN, { round, turn_token_id: tokenId });
  const sent = (await _sendAction(chat, 'combat', `**Round ${round}.** ${name}'s turn.`, extra)) === true;
  _mirrorToLiveRegion(`Round ${round}. ${name}'s turn.`);
  return sent;
}

export async function announceMessage(chat, message, assertive = false) {
  if (!_shouldAnnounce(chat)) return false;
  const sent = (await chat._send(message)) === true;
  _mirrorToLiveRegion(message, assertive);
  return sent;
}
