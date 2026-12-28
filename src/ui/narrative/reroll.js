/** Spending a point of a resource pool to roll again and keep the better total. */
import { fireFormulaRoll } from '../dice-helpers.js';
import { VTTError, ErrorType, showErrorNotification } from '../../utils/errorHandling.js';

/** The pool this character can spend on a reroll, or null when there is none or it is empty. */
export function rerollPool(ruleset, character) {
  const pool = ruleset?.character_sheet?.sections?.find((s) => s.kind === 'resource_pool' && s.reroll);
  return pool && Number(character?.[pool.field] ?? 0) > (pool.min ?? 0) ? pool : null;
}

/** Spends one point. False, after showing the error, when the write failed. */
export async function spendPoint(ui, character, pool) {
  try {
    await ui.patchEntity(character.id, { [pool.field]: Number(character[pool.field]) - 1 });
    return true;
  } catch (e) {
    showErrorNotification(new VTTError(ErrorType.STATE_WRITE, 'Failed to spend the point', e));
    return false;
  }
}

/** Posts a second roll for the same people as the first. The first message stays as it was. */
export async function rerollCheck(ui, character, pool, roll) {
  if (!(await spendPoint(ui, character, pool))) return;
  const { label, total, characterId, texts, unjudged, request } = roll.check;
  fireFormulaRoll(ui, roll.expression, label, {
    characterId, texts, unjudged, request, best: total, spent: pool.reroll.note, visibility: roll.visibility,
  });
}
