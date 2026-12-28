/**
 * Combat-related token actions: damage, healing, conditions.
 */

import { h } from 'preact';
import { Modal } from '../../ui/Modal.jsx';
import { openModal } from '../../ui/modal-host.js';
import { buildVttAction } from '../../chat/vtt-action.js';
import { isUnowned } from '../../ui/entity/ownership.js';
import { ACTION_TYPES, VTT_EVENTS } from '../../utils/constants.js';
import { updateTokenSafe } from './tokens.js';
import { syncHPFromToken } from '../../state/hp-sync.js';
import { applyModelHarm, broadcastDamageAudit, tellNotApplied } from './harm-models.js';
import { getConcentratingSpell } from '../../ui/spells-tab.js';
import { computeDerived } from '../../engine/computeDerived.js';
import { substituteTemplate } from '../../ui/narrative/announce.js';
import { getConditions } from '../../state/rulesets.js';
import { DamageDialog, ConditionDialog } from './combat-dialogs.js';

/**
 * Damage or heal a set of tokens. The amount applies to each, which is
 * what a fireball does; a split is the GM's arithmetic, not ours.
 */
export function openDamageModal(mr, ids, isHeal, targetLabel) {
  openModal((close) =>
    h(Modal, {
      id: 'dmg-modal', title: `${isHeal ? 'Heal' : 'Damage'} ${targetLabel}`,
      maxWidth: '300px', autoFocusSelector: '#dmg-amount', onClose: close,
    }, h(DamageDialog, {
      count: ids.length, isHeal, onClose: close,
      // Closes whatever landed: a second press would hit the tokens that took it again.
      onApply: async (amount) => {
        if (!isHeal) await applyDamageToTokens(mr, ids, amount);
        else for (const id of ids) await applyHealing(mr, id, amount);
      },
    })),
  );
}

export function showDamageDialog(mr, tokenId, type = 'damage') {
  const token = mr.state.tokens.get(tokenId);
  if (!token) return;
  openDamageModal(mr, [tokenId], type === 'heal', token.name);
}

/** True when the token took the damage. */
export function applyDamage(mr, tokenId, amount, action) {
  return applyDamageToTokens(mr, [tokenId], amount, action);
}

function _maybeAnnounceConcentration(mr, token, damage) {
  const character = mr.state.characters?.get?.(token.sheet_id);
  if (!character) return;
  if (![token, character].some((held) => held.conditions?.includes('concentration'))) return;
  const entry = getConcentratingSpell(character, mr.state.spells);
  if (!entry) return;
  const systemConfig = mr.state.settings?.systemConfig;
  const template = systemConfig?.spellcasting?.concentration_prompt;
  if (typeof template !== 'string') return;
  const dc = computeDerived(systemConfig, 'concentration_dc', { damage });
  if (dc == null) return;
  const message = substituteTemplate(template, { name: character.name, dc, spell: entry.spell.name });
  const save = systemConfig.spellcasting.concentration_save;
  // Only the GM may ask for a roll, and only a player can answer it.
  const action = save && mr.state.isGM?.() && !isUnowned(character)
    ? buildVttAction(ACTION_TYPES.REQUEST, {
      character_ids: [character.id], check: `saves:${save}`, target: dc, stake: `concentration on ${entry.spell.name}`,
    })
    : undefined;
  window.dispatchEvent(new CustomEvent(VTT_EVENTS.ANNOUNCE, { detail: { message, action } }));
}

async function damageToken(mr, id, amount, action) {
  const harmed = await applyModelHarm(mr, id, amount, { action });
  if (harmed !== null) return harmed;
  const token = mr.state.tokens.get(id);
  if (!token) return false;
  if (!Number.isFinite(token.hp_current)) return tellNotApplied(mr.state, token, false);
  const newHp = Math.max(0, token.hp_current - amount);
  const nextToken = { ...token, hp_current: newHp };
  const ok = await updateTokenSafe(mr, id, nextToken, 'Failed to apply damage');
  if (!ok) return false;
  await syncHPFromToken(mr.state, id, nextToken);
  window.dispatchEvent(new CustomEvent(VTT_EVENTS.DAMAGE, {
    detail: { tokenId: id, tokenName: token.name, damage: amount, newHp, maxHp: token.hp_max, action },
  }));
  broadcastDamageAudit(mr, {
    target_id: id, target_name: token.name, delta: -amount, kind: 'damage',
  });
  _maybeAnnounceConcentration(mr, token, amount);
  return true;
}

/**
 * `action` ({ action_id, actor_token_id }) ties the damage to the attack
 * that caused it, so the log can show them as one result. True when every
 * token took the damage.
 */
export async function applyDamageToTokens(mr, tokenIds, amount, action) {
  let allLanded = true;
  for (const id of tokenIds) {
    if (!(await damageToken(mr, id, amount, action))) allLanded = false;
  }
  return allLanded;
}

/** True when the token took the healing. */
export async function applyHealing(mr, tokenId, amount) {
  const harmed = await applyModelHarm(mr, tokenId, amount, { heal: true });
  if (harmed !== null) return harmed;
  const token = mr.state.tokens.get(tokenId);
  if (!token) return false;
  if (!Number.isFinite(token.hp_current)) return tellNotApplied(mr.state, token, true);
  const cap = Number.isFinite(token.hp_max) ? token.hp_max : Infinity;
  const newHp = Math.min(cap, token.hp_current + amount);
  const nextToken = { ...token, hp_current: newHp };
  const ok = await updateTokenSafe(mr, tokenId, nextToken, 'Failed to apply healing');
  if (!ok) return false;
  await syncHPFromToken(mr.state, tokenId, nextToken);
  window.dispatchEvent(new CustomEvent(VTT_EVENTS.HEAL, {
    detail: { tokenId, tokenName: token.name, heal: amount, newHp, maxHp: token.hp_max },
  }));
  broadcastDamageAudit(mr, {
    target_id: tokenId, target_name: token.name, delta: amount, kind: 'heal',
  });
  return true;
}

export function showConditionDialog(mr, tokenId) {
  const token = mr.state.tokens.get(tokenId);
  if (!token) return;
  openModal((close) =>
    h(Modal, {
      id: 'cond-modal', title: `Conditions: ${token.name}`, maxWidth: '420px', guardUnsaved: true, onClose: close,
    }, h(ConditionDialog, {
      systemConfig: mr.state?.settings?.systemConfig, token, onClose: close,
      onSave: (conditions, durations, levels) => updateTokenSafe(
        mr, tokenId, { ...token, ...levels, conditions, condition_durations: durations }, 'Failed to update conditions',
      ),
    })),
  );
}

export async function addCondition(mr, tokenId, cond) {
  const t = mr.state.tokens.get(tokenId);
  if (!t || (t.conditions || []).includes(cond)) return;
  const levelField = getConditions(mr.state.settings?.systemConfig).find((c) => c.key === cond)?.level_field;
  await updateTokenSafe(mr, tokenId, {
    ...t, conditions: [...(t.conditions || []), cond], ...(levelField ? { [levelField]: 1 } : {}),
  }, 'Failed to add condition');
}

export function tickConditionDurations(token) {
  const durations = token.condition_durations;
  if (!durations || typeof durations !== 'object' || Object.keys(durations).length === 0) {
    return { token, expired: [], changed: false };
  }
  const expired = [];
  const nextDurations = {};
  for (const [key, meta] of Object.entries(durations)) {
    const rounds = meta.duration_rounds - 1;
    if (rounds <= 0) expired.push(key);
    else nextDurations[key] = { ...meta, duration_rounds: rounds };
  }
  const conditions = (token.conditions || []).filter((c) => !expired.includes(c));
  return {
    token: { ...token, conditions, condition_durations: nextDurations },
    expired,
    changed: true,
  };
}

export async function removeCondition(mr, tokenId, cond) {
  const t = mr.state.tokens.get(tokenId);
  if (!t || !(t.conditions || []).includes(cond)) return;
  await updateTokenSafe(mr, tokenId, { ...t, conditions: t.conditions.filter(c => c !== cond) }, 'Failed to remove condition');
}
