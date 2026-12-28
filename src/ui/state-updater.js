/**
 * Event-handler adapters for dice / damage / heal
 * CustomEvents the canvas and combat pipeline dispatch. State-driven
 * side effects (settings / initiative / character) live in
 * `./state-effects.js` instead.
 */

import { esc } from '../utils/domHelpers.js';
import { describeNetworkError } from '../utils/errorHandling.js';
import { isTokenHpPublic } from '../utils/token-visibility.js';
import { LOG_KINDS, ACTION_TYPES } from '../utils/constants.js';
import { buildCombatAction, hitPoints } from '../chat/vtt-action.js';
import { logLocalAction } from './log-local-action.js';
import { signedInUserId } from './member-name.js';

const VISIBILITY_TAGS = { hidden: 'GM only', 'gm-room': 'GM only, private room', self: 'only you' };

function safeNum(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export async function handleDiceRollResult(ui, event) {
  const rollData = event.detail;
  ui.updateDiceResult(rollData);

  const labelPart = rollData.label ? ` <span style="color:var(--color-text-tertiary)">${esc(rollData.label)}</span>` : '';
  const textPart = rollData.text ? ` ${esc(rollData.text)}` : '';
  const tag = VISIBILITY_TAGS[rollData.visibility];
  const request = rollData.check?.request;
  const tagPart = tag ? ` <span style="color:var(--color-text-tertiary)">[${tag}]</span>` : '';
  ui._log(LOG_KINDS.DICE, `${esc(rollData.expression)} → <b>${safeNum(rollData.total)}</b>${labelPart}${textPart}${tagPart}`, {
    sender: signedInUserId(ui),
    answer: request && { request_id: request.action_id, character_id: rollData.check.characterId },
  });

  if (ui.chat && rollData.visibility !== 'self') {
    try {
      await ui.chat.postDiceRollToChat(rollData);
    } catch (e) {
      ui._toast(`Couldn't post the roll to chat. ${describeNetworkError(e)}`, 'error');
    }
  }
}

// The echoed announcement is the log entry when it was sent; the local row
// and float are the fallback for announcements that are off, failed or have
// no chat. `buildAction` runs only for the fallback.
async function announceOrLog(ui, send, failure, row, buildAction) {
  let announced = false;
  if (ui.chat) {
    try {
      announced = (await send()) === true;
    } catch (e) {
      ui._toast(`${failure} ${describeNetworkError(e)}`, 'error');
    }
  }
  if (!announced) logLocalAction(ui, LOG_KINDS.COMBAT, row, buildAction());
}

// Stress, wound and off-hp pool harm raise the events with no hit points.
const hasHp = (newHp, maxHp) => newHp != null && maxHp != null;
const hpSuffix = (newHp, maxHp) => (hasHp(newHp, maxHp) ? ` → ${safeNum(newHp)}/${safeNum(maxHp)} HP` : '');

export async function handleDamage(ui, event) {
  const { tokenId, tokenName, damage, newHp, maxHp, source, action } = event.detail;
  const numDamage = safeNum(damage);
  const numNewHp = safeNum(newHp);
  const numMaxHp = safeNum(maxHp);
  ui.state.recordDamage?.({
    actor: ui.widgetManager?.userId ?? null,
    target_id: tokenId,
    target_name: tokenName,
    delta: -numDamage,
    kind: 'damage',
    source: source ?? null,
  });
  const token = ui.state.tokens?.get?.(tokenId);
  const showHp = hasHp(newHp, maxHp) && (token ? isTokenHpPublic(token) : true);
  await announceOrLog(
    ui,
    () => ui.chat.announceDamage(
      tokenName,
      numDamage,
      showHp ? numNewHp : null,
      showHp ? numMaxHp : null,
      { showHp, action: { ...action, target_token_id: tokenId } },
    ),
    "Couldn't announce damage in chat.",
    `${esc(tokenName)} takes <b>${numDamage}</b> damage${hpSuffix(newHp, maxHp)}`,
    () => buildCombatAction(ui.state, ACTION_TYPES.DAMAGE, {
      ...action, target_token_id: tokenId, delta: -numDamage, hp: hitPoints(showHp, numNewHp, numMaxHp),
    }),
  );
}

/** Chat posts the line. The sender's own message is not echoed into their log, so it gets a row here. A line with an action comes back as a card. */
export function handleAnnounce(ui, event) {
  const { message, action } = event.detail;
  if (action && ui.state.settings?.performance?.enable_chat_announcements !== false) return;
  ui._log(LOG_KINDS.COMBAT, esc(message));
}

export async function handleHeal(ui, event) {
  const { tokenId, tokenName, heal, newHp, maxHp, source, action } = event.detail;
  const numHeal = safeNum(heal);
  const numNewHp = safeNum(newHp);
  const numMaxHp = safeNum(maxHp);
  ui.state.recordDamage?.({
    actor: ui.widgetManager?.userId ?? null,
    target_id: tokenId,
    target_name: tokenName,
    delta: numHeal,
    kind: 'heal',
    source: source ?? null,
  });
  const token = ui.state.tokens?.get?.(tokenId);
  const showHp = hasHp(newHp, maxHp) && (token ? isTokenHpPublic(token) : true);
  await announceOrLog(
    ui,
    () => ui.chat.announceHeal(
      tokenName,
      numHeal,
      showHp ? numNewHp : null,
      showHp ? numMaxHp : null,
      { showHp, action: { ...action, target_token_id: tokenId } },
    ),
    "Couldn't announce heal in chat.",
    `${esc(tokenName)} regains <b>${numHeal}</b>${hpSuffix(newHp, maxHp)}`,
    () => buildCombatAction(ui.state, ACTION_TYPES.HEAL, {
      ...action, target_token_id: tokenId, delta: numHeal, hp: hitPoints(showHp, numNewHp, numMaxHp),
    }),
  );
}

function formatModifier(n) {
  if (!n) return '';
  return n > 0 ? ` + ${n}` : ` - ${-n}`;
}

export function updateDiceResult(ui, rollData) {
  const { expression, results, modifiers, total, label } = rollData;
  // Advantage / disadvantage rolls produce two dice with one kept and one
  // dropped. Detection: the expression carries the `kh1`/`kl1` modifier,
  // or the label says "Advantage" / "Disadvantage". The kept die is the
  // max for advantage, the min for disadvantage. Standard rolls fall
  // through to the plain join.
  const isAdv = /kh1\b/i.test(expression || '') || label === 'Advantage';
  const isDis = /kl1\b/i.test(expression || '') || label === 'Disadvantage';
  let diceHtml;
  if ((isAdv || isDis) && Array.isArray(results) && results.length === 2) {
    const [a, b] = results;
    const keptValue = isAdv ? Math.max(a, b) : Math.min(a, b);
    // If the two dice are equal, mark the first as kept; visually the
    // pair reads identically and consumers (tests, screen readers) only
    // need a stable rendering, not a coin flip.
    let keptIndex = -1;
    for (let i = 0; i < 2; i++) {
      if (results[i] === keptValue && keptIndex === -1) { keptIndex = i; }
    }
    const spans = results.map((v, i) => {
      const cls = i === keptIndex ? 'dice-result__kept' : 'dice-result__dropped';
      return `<span class="${cls}">${esc(String(v))}</span>`;
    });
    diceHtml = `[ ${spans.join(' ')} ]`;
  } else {
    diceHtml = esc(results.join(' + '));
  }
  ui._latestDiceResult = `
    ${esc(expression)} → <span style="font-weight: 500;">${diceHtml}${formatModifier(modifiers)} = </span><span class="dice-result__total">${esc(String(total))}</span>
    ${label ? `<span class="dice-result__label">${esc(label)}</span>` : ''}
  `;
}
