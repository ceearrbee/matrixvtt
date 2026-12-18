/**
 * Damage and healing for rulesets that do not count hit points: stress boxes,
 * and wounds from damage compared with a resist number. Each `apply` function
 * returns null when the ruleset works another way, so the caller falls back to
 * hit points, and otherwise whether the change was written.
 */

import { EVENT_TYPES, TOAST_LEVEL, VTT_EVENTS } from '../../utils/constants.js';
import { emitVttError as emitError } from '../../utils/errorHandling.js';
import { logger } from '../../utils/logger.js';
import { toast } from '../../ui/notifications.js';
import { conditionLabel, harmTrack, hitPointsLabel } from '../../state/rulesets.js';
import { raisesOver } from '../../engine/outcomes.js';
import { applyStressToBoxes } from './damage.js';

/** @typedef {{ heal?: boolean, action?: any }} HarmOptions */

export function broadcastDamageAudit(mr, entry) {
  if (!mr.state?.sendRoomEvent) return;
  // Best-effort: the local log already captured the entry.
  mr.state.sendRoomEvent(EVENT_TYPES.DAMAGE_EVENT, {
    ts: Date.now(),
    actor: mr.state.widgetManager?.userId ?? null,
    ...entry,
  }).catch((err) => logger.debug('DamageAudit', 'broadcast failed', err));
}

export function sheetOf(state, token) {
  if (!token?.sheet_id) return null;
  return state.characters?.get?.(token.sheet_id) ?? state.npcs?.get?.(token.sheet_id) ?? null;
}

/**
 * Writes `harm` to the sheet and mirrors it on the token, where the map overlays
 * read it. `sheetHarm` replaces `harm` on the sheet when the two are shaped
 * differently. True when both writes went through. A change that landed
 * raises the damage or heal event, which has no hit points to show.
 */
async function writeHarm(mr, tokenId, harm, { sheetHarm = harm, tokenOnly = {}, landed, heal, action }) {
  const token = mr.state.tokens.get(tokenId);
  const sheet = sheetOf(mr.state, token);
  try {
    if (sheet && mr.state.characters.has(sheet.id)) await mr.state.updateCharacter(sheet.id, { ...sheet, ...sheetHarm });
    else if (sheet) await mr.state.updateNPC(sheet.id, { ...sheet, ...sheetHarm });
    await mr.state.updateToken(tokenId, { ...token, ...harm, ...tokenOnly });
    if (landed === 0) return true;
    broadcastDamageAudit(mr, {
      target_id: tokenId, target_name: token.name,
      delta: heal ? landed : -landed, kind: heal ? 'heal' : 'damage',
    });
    window.dispatchEvent(new CustomEvent(heal ? VTT_EVENTS.HEAL : VTT_EVENTS.DAMAGE, {
      detail: { tokenId, tokenName: token.name, [heal ? 'heal' : 'damage']: landed, action },
    }));
    return true;
  } catch (e) {
    emitError(heal ? 'Failed to apply healing' : 'Failed to apply damage', e);
    return false;
  }
}

/**
 * The first named track of the ruleset's stress section (Fate Physical, Risus
 * Dice lost), or null when the sheet keeps one flat array of boxes.
 */
function firstStressTrack(systemConfig) {
  const sections = systemConfig?.character_sheet?.sections ?? [];
  const section = sections.find((s) => s.kind === 'box_track' && s.field === 'stress' && s.tracks?.length);
  return section?.tracks[0] ?? null;
}

/**
 * Damage ticks boxes. Only the part of a hit the track took is audited; what
 * it could not take is the GM's call under the ruleset, so they are told.
 */
async function applyStressHarm(mr, tokenId, amount, heal, action) {
  const harmModel = mr.state.settings?.systemConfig?.harm_model;
  if (harmModel?.type !== 'stress') return null;
  const token = mr.state.tokens.get(tokenId);
  if (!token) return false;

  const sheet = sheetOf(mr.state, token);
  const named = sheet ? firstStressTrack(mr.state.settings.systemConfig) : null;
  // Older sheets keep one flat array where the ruleset now names tracks; it is the first track.
  const flat = Array.isArray(sheet?.stress);
  const capacities = named?.capacities ?? harmModel.boxes ?? [];
  const stored = named && !flat ? sheet.stress?.[named.name] : (sheet ?? token).stress;
  const current = Array.isArray(stored) ? stored : capacities.map(() => false);
  const { boxes, landed } = applyStressToBoxes(current, capacities, amount, { heal });

  if (!heal && landed < amount) {
    toast(null, `${token.name}'s stress track did not absorb ${amount - landed} of ${amount} harm.`, TOAST_LEVEL.WARN);
  }
  if (landed === 0) return true;
  // The token mirror stays one array, which is what the pip overlay reads.
  const sheetHarm = named ? { stress: { ...(flat ? {} : sheet.stress), [named.name]: boxes } } : undefined;
  return writeHarm(mr, tokenId, { stress: boxes }, { sheetHarm, landed, heal, action });
}

const woundLimit = (harm, source) => Number(source[harm.max_field] ?? harm.max_default ?? 0);

/**
 * What `damage` does to a token: null when the ruleset or the sheet has no
 * resist number. Someone who already has the hit condition takes at least
 * one wound.
 */
export function woundsFrom(state, token, damage) {
  const systemConfig = state.settings?.systemConfig;
  const harm = systemConfig?.harm_model;
  const source = sheetOf(state, token) ?? token;
  const resist = harm?.resist_field ? source?.[harm.resist_field] : undefined;
  if (typeof resist !== 'number') return null;
  if (damage < resist) return { landed: false, wounds: 0, count: 0, conditions: [], text: 'no effect' };

  const already = (token.conditions ?? []).includes(harm.hit_condition);
  const wounds = Math.max(raisesOver(systemConfig, damage, resist), already ? 1 : 0);
  const count = Number(source[harm.count_field] ?? 0) + wounds;
  const out = count > woundLimit(harm, source);
  const label = (key) => conditionLabel(systemConfig, key);
  const woundText = wounds === 1 ? '1 wound' : `${wounds} wounds`;
  return {
    landed: true, wounds, count,
    conditions: out ? [harm.hit_condition, harm.out_condition] : [harm.hit_condition],
    text: [label(harm.hit_condition), wounds > 0 && woundText].filter(Boolean).join(' and ') + (out ? `, ${label(harm.out_condition)}` : ''),
  };
}

async function applyWoundHarm(mr, tokenId, amount, heal, action) {
  const token = mr.state.tokens.get(tokenId);
  const harm = mr.state.settings?.systemConfig?.harm_model;
  const field = harm?.count_field;
  if (!token || !field) return null;
  if (heal) {
    const source = sheetOf(mr.state, token) ?? token;
    const had = Number(source[field] ?? 0);
    const healed = Math.min(had, amount);
    if (!(healed > 0)) return true;
    // Healing back under the limit ends the out condition. The hit condition ends by its own rule.
    const recovered = had - healed <= woundLimit(harm, source) && token.conditions?.includes(harm.out_condition);
    const tokenOnly = recovered ? { conditions: token.conditions.filter((c) => c !== harm.out_condition) } : {};
    return writeHarm(mr, tokenId, { [field]: had - healed }, { tokenOnly, landed: healed, heal, action });
  }
  const result = woundsFrom(mr.state, token, amount);
  if (!result) return null;
  toast(null, `${token.name}: ${result.text}.`, TOAST_LEVEL.INFO);
  if (!result.landed) return true;
  const conditions = [...new Set([...(token.conditions ?? []), ...result.conditions])];
  return writeHarm(mr, tokenId, { [field]: result.count }, { tokenOnly: { conditions }, landed: result.wounds, heal, action });
}

/**
 * The sheet track of a pool harm model that keeps its number in a field other
 * than hp_current (Body Points, Harm), or null when hit points apply.
 */
function offHpPoolTrack(state) {
  const systemConfig = state.settings?.systemConfig;
  if (systemConfig?.harm_model?.type !== 'pool') return null;
  const track = harmTrack(systemConfig);
  return track?.current_field && track.current_field !== 'hp_current' ? track : null;
}

/** Tells the user that nothing changed because the token has no number to change. Returns false. */
export function tellNotApplied(state, token, heal) {
  const label = hitPointsLabel(state.settings?.systemConfig);
  toast(null, `${heal ? 'Healing' : 'Damage'} did not apply to ${token.name}: no ${label} found.`, TOAST_LEVEL.WARN);
  return false;
}

/**
 * Damage or healing on a pool that lives on the sheet. False when it changed
 * nothing: the sheet has no number in that field, or the write failed.
 */
async function applyPoolHarm(mr, tokenId, amount, track, heal, action) {
  const token = mr.state.tokens.get(tokenId);
  const sheet = sheetOf(mr.state, token);
  const field = track.current_field;
  const current = sheet?.[field];
  if (!Number.isFinite(current)) return tellNotApplied(mr.state, token, heal);
  const max = Number.isFinite(sheet[track.max_field]) ? sheet[track.max_field] : Infinity;
  const next = heal ? Math.min(max, current + amount) : Math.max(0, current - amount);
  if (next === current) return true;
  // The token carries the maximum too, since the bar overlay reads both from the token.
  const harm = Number.isFinite(max) ? { [field]: next, [track.max_field]: max } : { [field]: next };
  return writeHarm(mr, tokenId, harm, { landed: Math.abs(next - current), heal, action });
}

/**
 * Applies the ruleset's own harm model: stress, wounds or a pool off hp_current.
 * Null when hit points apply, otherwise true when the change was written.
 */
export async function applyModelHarm(mr, tokenId, amount, { heal = false, action } = /** @type {HarmOptions} */ ({})) {
  const viaModel = (await applyStressHarm(mr, tokenId, amount, heal, action)) ?? (await applyWoundHarm(mr, tokenId, amount, heal, action));
  if (viaModel !== null) return viaModel;
  const pool = offHpPoolTrack(mr.state);
  return pool && mr.state.tokens.has(tokenId) ? applyPoolHarm(mr, tokenId, amount, pool, heal, action) : null;
}
