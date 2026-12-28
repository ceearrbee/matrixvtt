/** What the last throw means to the character it was for. Points can still be spent on it. */
import { lastThrowSignal } from '../../state/ui-signals.js';

/** The system's own check total when it has one. */
export const shownTotal = (roll) => roll.check?.total ?? roll.total;

/** The check of this character that was thrown last, or null. */
export function openCheck(entity) {
  const roll = lastThrowSignal.value?.roll;
  return roll?.check && entity && roll.check.characterId === entity.id ? roll : null;
}

/** The dice stay as they fell. Only the total that counts changes. */
export function changeTotal(total) {
  const { roll, count } = lastThrowSignal.value;
  lastThrowSignal.value = { count, roll: { ...roll, check: { ...roll.check, total } } };
}
