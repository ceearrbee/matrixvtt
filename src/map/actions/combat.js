/**
 * Combat-related token actions: damage, healing, conditions.
 */

import { h } from 'preact';
import { Modal } from '../../ui/Modal.jsx';
import { openModal } from '../../ui/modal-host.js';
import { VTT_EVENTS, EVENT_TYPES, TOAST_LEVEL } from '../../utils/constants.js';
import { emitVttError as emitError } from '../../utils/errorHandling.js';
import { logger } from '../../utils/logger.js';
import { toast } from '../../ui/notifications.js';
import { updateTokenSafe } from './tokens.js';
import { syncHPFromToken } from '../../state/hp-sync.js';
import { applyStressToBoxes } from './damage.js';
import { getConcentratingSpell } from '../../ui/spells-tab.js';
import { computeDerived } from '../../engine/computeDerived.js';
import { substituteTemplate } from '../../ui/narrative/announce.js';
import { DamageDialog, ConditionDialog } from './combat-dialogs.js';

/**
 * Stress-model damage/heal. Damage ticks boxes on the linked sheet and
 * mirrors the track onto the token so the pip overlay updates. Only the
 * part of a hit the track took is audited; what it could not take is the
 * GM's call under the ruleset, so they are told instead.
 * Returns true when the stress path handled the write; false defers to
 * the hp-pool path.
 */
async function applyStressHarm(mr, tokenId, amount, { heal = false } = {}) {
  const harmModel = mr.state.settings?.systemConfig?.harm_model;
  if (harmModel?.type !== 'stress') return false;

  const token = mr.state.tokens.get(tokenId);
  if (!token) return true;
  const isCharacter = token.sheet_id && mr.state.characters.has(token.sheet_id);
  const sheet = token.sheet_id
    ? (mr.state.characters.get(token.sheet_id) ?? mr.state.npcs.get(token.sheet_id))
    : null;
  const capacities = harmModel.boxes ?? [];
  const source = sheet ?? token;
  const current = Array.isArray(source.stress) ? source.stress : capacities.map(() => false);
  const { boxes, landed } = applyStressToBoxes(current, capacities, amount, { heal });

  if (!heal && landed < amount) {
    toast(null, `${token.name}'s stress track did not absorb ${amount - landed} of ${amount} harm.`, TOAST_LEVEL.WARN);
  }
  if (landed === 0) return true;

  try {
    if (sheet) {
      const write = isCharacter
        ? (id, v) => mr.state.updateCharacter(id, v)
        : (id, v) => mr.state.updateNPC(id, v);
      await write(sheet.id, { ...sheet, stress: boxes });
    }
    await mr.state.updateToken(tokenId, { ...token, stress: boxes });
    _broadcastDamageAudit(mr, {
      target_id: tokenId, target_name: token.name,
      delta: heal ? landed : -landed, kind: heal ? 'heal' : 'damage',
    });
  } catch (e) {
    emitError(heal ? 'Failed to apply healing' : 'Failed to apply damage', e);
  }
  return true;
}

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
      onApply: async (amount) => {
        if (!isHeal) return applyDamageToTokens(mr, ids, amount);
        for (const id of ids) await applyHealing(mr, id, amount);
      },
    })),
  );
}

export function showDamageDialog(mr, tokenId, type = 'damage') {
  const token = mr.state.tokens.get(tokenId);
  if (!token) return;
  openDamageModal(mr, [tokenId], type === 'heal', token.name);
}

export async function applyDamage(mr, tokenId, amount, action) {
  await applyDamageToTokens(mr, [tokenId], amount, action);
}

function _maybeAnnounceConcentration(mr, token, damage) {
  const character = mr.state.characters?.get?.(token.sheet_id);
  if (!character) return;
  const entry = getConcentratingSpell(character, mr.state.spells);
  if (!entry) return;
  const systemConfig = mr.state.settings?.systemConfig;
  const template = systemConfig?.spellcasting?.concentration_prompt;
  if (typeof template !== 'string') return;
  const dc = computeDerived(systemConfig, 'concentration_dc', { damage });
  if (dc == null) return;
  const message = substituteTemplate(template, { name: character.name, dc, spell: entry.spell.name });
  window.dispatchEvent(new CustomEvent(VTT_EVENTS.ANNOUNCE, { detail: { message } }));
}

function _broadcastDamageAudit(mr, entry) {
  if (!mr.state?.sendRoomEvent) return;
  // Best-effort: the local log already captured the entry.
  mr.state.sendRoomEvent(EVENT_TYPES.DAMAGE_EVENT, {
    ts: Date.now(),
    actor: mr.state.widgetManager?.userId ?? null,
    ...entry,
  }).catch((err) => logger.debug('DamageAudit', 'broadcast failed', err));
}

/**
 * `action` ({ action_id, actor_token_id }) ties the damage to the attack
 * that caused it, so the log can show them as one result.
 */
export async function applyDamageToTokens(mr, tokenIds, amount, action) {
  for (const id of tokenIds) {
    if (await applyStressHarm(mr, id, amount)) continue;
    const token = mr.state.tokens.get(id);
    if (!Number.isFinite(token?.hp_current)) continue;
    const newHp = Math.max(0, token.hp_current - amount);
    const nextToken = { ...token, hp_current: newHp };
    const ok = await updateTokenSafe(mr, id, nextToken, 'Failed to apply damage');
    if (!ok) continue;
    await syncHPFromToken(mr.state, id, nextToken);
    window.dispatchEvent(new CustomEvent(VTT_EVENTS.DAMAGE, {
      detail: { tokenId: id, tokenName: token.name, damage: amount, newHp, maxHp: token.hp_max, action },
    }));
    _broadcastDamageAudit(mr, {
      target_id: id, target_name: token.name, delta: -amount, kind: 'damage',
    });
    _maybeAnnounceConcentration(mr, token, amount);
  }
}

export async function applyHealing(mr, tokenId, amount) {
  if (await applyStressHarm(mr, tokenId, amount, { heal: true })) return;
  const token = mr.state.tokens.get(tokenId);
  if (!Number.isFinite(token?.hp_current)) return;
  const cap = Number.isFinite(token.hp_max) ? token.hp_max : Infinity;
  const newHp = Math.min(cap, token.hp_current + amount);
  const nextToken = { ...token, hp_current: newHp };
  const ok = await updateTokenSafe(mr, tokenId, nextToken, 'Failed to apply healing');
  if (!ok) return;
  await syncHPFromToken(mr.state, tokenId, nextToken);
  window.dispatchEvent(new CustomEvent(VTT_EVENTS.HEAL, {
    detail: { tokenId, tokenName: token.name, heal: amount, newHp, maxHp: token.hp_max },
  }));
  _broadcastDamageAudit(mr, {
    target_id: tokenId, target_name: token.name, delta: amount, kind: 'heal',
  });
}

export function showConditionDialog(mr, tokenId) {
  const token = mr.state.tokens.get(tokenId);
  if (!token) return;
  openModal((close) =>
    h(Modal, {
      id: 'cond-modal', title: `Conditions: ${token.name}`, maxWidth: '420px', guardUnsaved: true, onClose: close,
    }, h(ConditionDialog, {
      systemConfig: mr.state?.settings?.systemConfig, token, onClose: close,
      onSave: (conditions, durations) => updateTokenSafe(
        mr, tokenId, { ...token, conditions, condition_durations: durations }, 'Failed to update conditions',
      ),
    })),
  );
}

export async function addCondition(mr, tokenId, cond) {
  const t = mr.state.tokens.get(tokenId);
  if (!t || (t.conditions || []).includes(cond)) return;
  await updateTokenSafe(mr, tokenId, { ...t, conditions: [...(t.conditions || []), cond] }, 'Failed to add condition');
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
