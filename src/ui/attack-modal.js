/**
 * Pure attack resolution (dice + damage). Modal UI lives in AttackModal.jsx,
 * which imports `resolveAttack` from here.
 */

import { esc } from '../utils/domHelpers.js';
import { LOG_KINDS, ACTION_TYPES, ATTACK_OUTCOMES, VTT_ACTION_FIELD } from '../utils/constants.js';
import { buildCombatAction } from '../chat/vtt-action.js';
import { logLocalAction } from './log-local-action.js';

function canApplyDamageToTarget(ui, target, targetTokenId) {
  if (typeof ui.state?.isGM === 'function' && ui.state.isGM()) return true;
  const myId = ui.widgetManager?.userId ?? ui.state?.widgetManager?.userId;
  if (!myId || target?.owner_user_id !== myId) return false;
  if (typeof ui.state?.canMoveToken === 'function') {
    return ui.state.canMoveToken(targetTokenId);
  }
  return true;
}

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

  const attackBonus = attackData.attack_bonus ?? 0;
  const bonusStr = attackBonus >= 0 ? `+${attackBonus}` : `${attackBonus}`;
  const attackFormula = (sysConfig.rolls?.attack ?? '1d20+{bonus}').replace('{bonus}', bonusStr).replace('+-', '-');

  const rollResult = ui.diceRoller.roll(attackFormula);
  const d1    = rollResult.rolls[0];
  const total = rollResult.result;
  const targetDefense = target[defenseKey] ?? 10;
  const defenseLabel  = defenseKey.toUpperCase();

  const isCrit   = d1 >= critThreshold;
  const isFumble = d1 <= fumbleThreshold;
  const isHit    = !isFumble && (isCrit || total >= targetDefense);

  const isGM = typeof ui.state?.isGM === 'function' ? ui.state.isGM() : false;
  const defenseSuffix = isGM ? ` vs ${esc(defenseLabel)} ${esc(String(targetDefense))}` : '';

  const actionId = crypto.randomUUID();
  let damageTotal = 0;
  if (isHit && attackData.damage) {
    let dmgFormula = attackData.damage;
    if (isCrit) dmgFormula = dmgFormula.replace(/(\d+)d(\d+)/gi, (_, n, s) => `${parseInt(n, 10) * 2}d${s}`);
    damageTotal = ui.diceRoller.roll(dmgFormula).result;

    if (resultContainer) {
      const canApply = canApplyDamageToTarget(ui, target, targetTokenId);
      const actionBtn = canApply
        ? `<button class="btn-primary attack-result__action" id="apply-damage-btn" data-damage="${String(damageTotal)}" data-action-id="${esc(actionId)}">Apply ${String(damageTotal)} damage to ${esc(target.name)}</button>`
        : `<button class="btn-primary attack-result__action" id="post-damage-btn" data-damage="${String(damageTotal)}" data-action-id="${esc(actionId)}">Post ${String(damageTotal)} damage to chat</button>`;
      resultContainer.innerHTML = `
        <div class="attack-result attack-result--hit">
          <div class="attack-result__roll">${isCrit ? 'Critical hit' : 'Hit'}: rolled ${String(total)}${defenseSuffix}</div>
          <div class="attack-result__damage">Damage: <strong>${String(damageTotal)}</strong> ${esc(attackData.damage_type || '')}</div>
          <div class="attack-result__actions">
            ${actionBtn}
          </div>
        </div>`;
    }
  } else if (resultContainer) {
    resultContainer.innerHTML = `
      <div class="attack-result attack-result--miss">
        <div class="attack-result__roll">${isFumble ? 'Fumble' : 'Miss'}: rolled ${String(total)}${defenseSuffix}</div>
      </div>`;
  }

  const attackerName = attacker.name;
  const targetName   = target.name;
  const chatMsg = isHit
    ? `**${attackerName}** hits **${targetName}** with ${attackData.name || 'an attack'} for **${damageTotal}** damage.`
    : `**${attackerName}** attacks **${targetName}** and misses.`;
  const action = buildCombatAction(ui.state, ACTION_TYPES.ATTACK, {
    action_id: actionId,
    actor_token_id: attackerTokenId,
    target_token_id: targetTokenId,
    // The target's defense stays out of the room event for everyone.
    roll: { total },
    outcome: attackOutcome(isHit, isCrit, isFumble),
    delta: damageTotal > 0 ? -damageTotal : undefined,
  });
  const sent = ui.chat ? (await ui.chat._send(chatMsg, { [VTT_ACTION_FIELD]: action })) === true : false;
  if (!sent) logLocalAction(ui, LOG_KINDS.COMBAT, esc(chatMsg.replace(/\*\*/g, '')), action);
  return true;
}

function attackOutcome(isHit, isCrit, isFumble) {
  if (isFumble) return ATTACK_OUTCOMES.FUMBLE;
  if (!isHit) return ATTACK_OUTCOMES.MISS;
  return isCrit ? ATTACK_OUTCOMES.CRIT : ATTACK_OUTCOMES.HIT;
}
