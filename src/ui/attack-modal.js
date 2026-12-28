/**
 * Pure attack resolution (dice + damage). Modal UI lives in AttackModal.jsx,
 * which imports `resolveAttack` from here.
 */

import { esc } from '../utils/domHelpers.js';
import { LOG_KINDS, ACTION_TYPES, ATTACK_OUTCOMES, VTT_ACTION_FIELD } from '../utils/constants.js';
import { buildCombatAction, rollField } from '../chat/vtt-action.js';
import { logLocalAction } from './log-local-action.js';
import { rollVisibilitySignal, showThrow } from '../state/ui-signals.js';
import { expandFormula, typedModifier } from './dice-helpers.js';
import { isCriticalFailure, raisesOver, settleRoll } from '../engine/outcomes.js';
import { sheetOf, woundsFrom } from '../map/actions/harm-models.js';
import { applyDamage } from '../map/actions/combat.js';

/** Applies the damage of an attack. It writes through the state, so it lands with no map mounted too. */
export function landDamage(ui, targetId, damage, action) {
  return ui.mapRenderer ? ui.mapRenderer.applyDamage(targetId, damage, action) : applyDamage({ state: ui.state }, targetId, damage, action);
}

function canApplyDamageToTarget(ui, target, targetTokenId) {
  if (typeof ui.state?.isGM === 'function' && ui.state.isGM()) return true;
  const myId = ui.widgetManager?.userId ?? ui.state?.widgetManager?.userId;
  if (!myId || target?.owner_user_id !== myId) return false;
  if (typeof ui.state?.canMoveToken === 'function') {
    return ui.state.canMoveToken(targetTokenId);
  }
  return true;
}

/** Puts the button that applies or posts the damage into the result. The modal turns it on once the attack is sent. */
function addDamageButton(ui, resultContainer, targetTokenId, damage, actionId) {
  const target = ui.state.tokens.get(targetTokenId);
  const canApply = canApplyDamageToTarget(ui, target, targetTokenId);
  const button = document.createElement('button');
  button.className = 'btn-primary attack-result__action';
  button.id = canApply ? 'apply-damage-btn' : 'post-damage-btn';
  button.disabled = true;
  button.dataset.damage = String(damage);
  button.dataset.actionId = actionId;
  button.textContent = canApply ? `Apply ${damage} damage to ${target.name}` : `Post ${damage} damage to chat`;
  resultContainer.querySelector('.attack-result__actions').append(button);
}

function rollDamage(ui, formula) {
  const { result, rolls } = ui.diceRoller.roll(formula);
  return { expression: formula, results: rolls, total: Math.max(0, result) };
}

/**
 * Lands the attack on the table, with its damage when it does any.
 * @returns the `roll` field that tells the room
 */
function landAttack(attacker, attackData, attack, damage) {
  const type = attackData.damage_type;
  const roll = {
    ...attack, label: attackData.name || 'Attack', visibility: rollVisibilitySignal.value,
    damage: damage && { ...damage, ...(type && { type }) },
  };
  showThrow({ ...roll, who: attacker.name });
  return rollField(roll);
}

/** A raise adds a die. Where the ruleset says so, every damage die can explode. */
function damageFormula(formula, combatRules, { isCrit, raises }) {
  let out = formula;
  if (isCrit) out = out.replace(/(\d+)d(\d+)/gi, (_, n, s) => `${parseInt(n, 10) * 2}d${s}`);
  if (raises > 0 && combatRules.raise_damage) out += `+${combatRules.raise_damage}`;
  return combatRules.damage_explodes ? out.replace(/d(\d+)(?![\d!])/gi, 'd$1!') : out;
}

/**
 * @returns {Promise<false | { total: number, final: boolean }>} false when nothing was rolled.
 *   `final` marks a critical failure. `attackData.best` is the total a reroll has to beat.
 */
export async function resolveAttack(ui, attackerTokenId, targetTokenId, attackData, resultContainer) {
  const attacker = ui.state.tokens.get(attackerTokenId);
  const target   = ui.state.tokens.get(targetTokenId);
  if (!attacker || !target) {
    ui._toast('Select a target before attacking.', 'warn');
    return false;
  }

  const sysConfig = ui.state.settings.systemConfig ?? {};
  const combatRules = sysConfig.combat ?? {};
  const critThreshold  = combatRules.critThreshold  ?? 20;
  const fumbleThreshold = combatRules.fumbleThreshold ?? 1;
  const defenseKey = combatRules.defenseKey ?? 'ac';

  const template = sysConfig.rolls?.attack ?? '1d20+{bonus}';
  const typed = typedModifier(template);
  const attackBonus = (attackData.attack_bonus ?? 0) + typed.value;
  const note = [typed.name, attackData.note].filter(Boolean).map((part) => `, ${part}`).join('');
  const attackFormula = expandFormula(ui, template, {
    bonus: attackBonus, mod: attackBonus, score: attackData.attack_die ?? combatRules.attack_die?.default,
  });

  const rollResult = ui.diceRoller.roll(attackFormula);
  const d1    = rollResult.rolls[0];
  const { total, outcome } = settleRoll(sysConfig, { total: rollResult.result, rolls: rollResult.rolls }, attackData.best);
  const attackThrow = { expression: attackFormula, results: rollResult.rolls, total };
  if (combatRules.defenseKey === null) return reportAttack(ui, { attackerTokenId, targetTokenId, attackData, attackThrow, total, band: outcome?.label, note, resultContainer });
  const targetDefense = target[defenseKey] ?? sheetOf(ui.state, target)?.[defenseKey] ?? 10;
  const defenseLabel  = combatRules.defenseLabel ?? defenseKey.toUpperCase();

  const isCrit   = d1 >= critThreshold;
  const isFinal  = isCriticalFailure(sysConfig, rollResult.rolls);
  const isFumble = isFinal || d1 <= fumbleThreshold;
  const isHit    = !isFumble && (isCrit || total >= targetDefense);
  const raises   = isHit ? raisesOver(sysConfig, total, targetDefense) : 0;

  const isGM = typeof ui.state?.isGM === 'function' ? ui.state.isGM() : false;
  const defenseSuffix = isGM ? ` vs ${esc(defenseLabel)} ${esc(String(targetDefense))}` : '';

  const actionId = crypto.randomUUID();
  let damageTotal = 0;
  let damageThrow = null;
  let wounds = null;
  if (isHit && attackData.damage) {
    damageThrow = rollDamage(ui, damageFormula(attackData.damage, combatRules, { isCrit, raises }));
    damageTotal = damageThrow.total;
    wounds = woundsFrom(ui.state, target, damageTotal);

    if (resultContainer) {
      resultContainer.innerHTML = `
        <div class="attack-result attack-result--hit">
          <div class="attack-result__roll">${isCrit ? 'Critical hit' : raises > 0 ? 'Hit with a raise' : 'Hit'}: rolled ${String(total)}${defenseSuffix}</div>
          <div class="attack-result__damage">Damage: <strong>${String(damageTotal)}</strong> ${esc(attackData.damage_type || '')}${wounds ? `: ${esc(wounds.text)}` : ''}</div>
          <div class="attack-result__actions"></div>
        </div>`;
      if (!wounds || wounds.landed) addDamageButton(ui, resultContainer, targetTokenId, damageTotal, actionId);
    }
  } else if (resultContainer) {
    resultContainer.innerHTML = `
      <div class="attack-result attack-result--miss">
        <div class="attack-result__roll">${isFumble ? 'Fumble' : 'Miss'}: rolled ${String(total)}${defenseSuffix}</div>
      </div>`;
  }

  const roll = landAttack(attacker, attackData, attackThrow, damageThrow);
  const attackerName = attacker.name;
  const targetName   = target.name;
  const chatMsg = isHit
    ? `**${attackerName}** hits **${targetName}** with ${attackData.name || 'an attack'}${raises > 0 ? ' and a raise' : ''} for **${damageTotal}** damage${wounds ? `: ${wounds.text}` : ''}${note}.`
    : `**${attackerName}** attacks **${targetName}** and misses${note}.`;
  const action = buildCombatAction(ui.state, ACTION_TYPES.ATTACK, {
    action_id: actionId,
    actor_token_id: attackerTokenId,
    target_token_id: targetTokenId,
    // The target's defense stays out of the room event for everyone.
    roll,
    outcome: attackOutcome(isHit, isCrit, isFumble),
    delta: damageTotal > 0 ? -damageTotal : undefined,
    effect: wounds?.text,
  });
  await tellAttack(ui, chatMsg, action);
  return { total, final: isFinal };
}

/**
 * Says an attack in chat the way the roll setting says: to the room, to the
 * GMs only, to the GMs' private room, or nowhere. What the room does not
 * echo back is logged on this client.
 */
export async function tellAttack(ui, chatMsg, action) {
  const mode = rollVisibilitySignal.value;
  const field = { [VTT_ACTION_FIELD]: action };
  let sent = false;
  if (ui.chat && mode === 'gm-room') {
    await ui.chat._sendToGmRoom(chatMsg, { vtt_visibility: 'gm', vtt_gm_room: true, ...field });
  } else if (ui.chat && mode !== 'self') {
    const gmOnly = mode === 'hidden' ? { vtt_visibility: 'gm' } : {};
    sent = (await ui.chat._send(chatMsg, { ...gmOnly, ...field })) === true;
  }
  if (!sent) logLocalAction(ui, LOG_KINDS.COMBAT, esc(chatMsg.replace(/\*\*/g, '')), action);
}

/**
 * An attack in a game with no defense number to compare with. The dialog and
 * the room get both rolls, and the people at the game say whether it hits.
 */
async function reportAttack(ui, { attackerTokenId, targetTokenId, attackData, attackThrow, total, band, note, resultContainer }) {
  const target = ui.state.tokens.get(targetTokenId);
  const actionId = crypto.randomUUID();
  const damageThrow = attackData.damage ? rollDamage(ui, attackData.damage) : null;
  const damage = damageThrow?.total ?? null;
  const roll = landAttack(ui.state.tokens.get(attackerTokenId), attackData, attackThrow, damageThrow);
  const type = attackData.damage_type ? ` ${attackData.damage_type}` : '';
  if (resultContainer) {
    resultContainer.innerHTML = `
      <div class="attack-result">
        <div class="attack-result__roll">Rolled ${String(total)}${band ? `, ${esc(band)}` : ''}</div>
        ${damage === null ? '' : `<div class="attack-result__damage">Damage on a hit: <strong>${String(damage)}</strong>${esc(type)}</div>
        <div class="attack-result__actions"></div>`}
      </div>`;
    if (damage !== null) addDamageButton(ui, resultContainer, targetTokenId, damage, actionId);
  }
  const onHit = damage === null ? '' : ` Damage on a hit: **${damage}**${type}.`;
  await tellAttack(
    ui,
    `**${ui.state.tokens.get(attackerTokenId).name}** attacks **${target.name}** with ${attackData.name || 'an attack'}, rolls **${total}**${band ? `, ${band.charAt(0).toLowerCase()}${band.slice(1)}` : ''}${note}.${onHit}`,
    buildCombatAction(ui.state, ACTION_TYPES.ATTACK, {
      action_id: actionId, actor_token_id: attackerTokenId, target_token_id: targetTokenId, roll,
      effect: damage === null ? undefined : `${damage} damage on a hit`,
    }),
  );
  return { total, final: false };
}

function attackOutcome(isHit, isCrit, isFumble) {
  if (isFumble) return ATTACK_OUTCOMES.FUMBLE;
  if (!isHit) return ATTACK_OUTCOMES.MISS;
  return isCrit ? ATTACK_OUTCOMES.CRIT : ATTACK_OUTCOMES.HIT;
}
