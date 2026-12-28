/**
 * Harm kept off hp_current (stress boxes, wounds, Body Points) lives on the
 * sheet, with a copy on the token. Only tokens have an undo history, so an
 * undone token gives its copy back to the sheet.
 */

import { harmTrack } from './rulesets.js';

const HARM_BASELINE_ORIGIN = 'harm-baseline';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The first named track of the ruleset's stress section (Fate Physical, Risus
 * Dice lost), or null when the sheet keeps one flat array of boxes.
 */
export function firstStressTrack(systemConfig) {
  const sections = systemConfig?.character_sheet?.sections ?? [];
  const section = sections.find((s) => s.kind === 'box_track' && s.field === 'stress' && s.tracks?.length);
  return section?.tracks[0] ?? null;
}

function harmField(systemConfig) {
  const harm = systemConfig?.harm_model;
  if (harm?.type === 'stress') return 'stress';
  if (harm?.type === 'wounds') return harm.count_field ?? null;
  const field = harm?.type === 'pool' ? harmTrack(systemConfig)?.current_field : null;
  return field && field !== 'hp_current' ? field : null;
}

/**
 * Puts the sheet's harm from before a hit on the token, outside the undo
 * history, so that undoing the hit has the right number to return to.
 */
export function recordHarmBaseline(state, tokenId, harm) {
  const token = state.tokens.get(tokenId);
  if (Object.entries(harm).every(([field, value]) => same(token[field], value))) return;
  state.yjs?.doc.transact(() => state.yjs.tokensMap.set(tokenId, { ...token, ...harm }), HARM_BASELINE_ORIGIN);
}

/**
 * Copies the harm of a token changed by undo or redo to its sheet. A sheet that
 * no longer holds what the token showed was edited since, and stays as it is.
 */
export async function syncHarmFromToken(state, was, now) {
  const systemConfig = state.settings?.systemConfig;
  const field = harmField(systemConfig);
  if (!field || now[field] === undefined || same(was[field], now[field])) return;
  const isCharacter = state.characters.has(now.sheet_id);
  const sheet = isCharacter ? state.characters.get(now.sheet_id) : state.npcs.get(now.sheet_id);
  if (!sheet) return;
  const track = field === 'stress' ? firstStressTrack(systemConfig) : null;
  const held = track ? sheet.stress?.[track.name] : sheet[field];
  if (!same(held, was[field])) return;
  const value = track ? { ...sheet.stress, [track.name]: now.stress } : now[field];
  const next = { ...sheet, [field]: value };
  await (isCharacter ? state.updateCharacter(now.sheet_id, next) : state.updateNPC(now.sheet_id, next));
}
