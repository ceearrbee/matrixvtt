/** The throw that lies on the felt. Points can still be spent on it while it is there. */
import { signal } from '@preact/signals';

/** @type {import('@preact/signals').Signal<{ roll: any, count: number } | null>} */
export const feltSignal = signal(null);

/** The check of this character on the felt, or null for another roll or an empty felt. */
export function openCheck(entity) {
  const roll = feltSignal.value?.roll;
  return roll?.check && entity && roll.check.characterId === entity.id ? roll : null;
}

/** The dice stay as they fell. Only the total that counts changes. */
export function changeTotal(total) {
  const { roll, count } = feltSignal.value;
  feltSignal.value = { count, roll: { ...roll, check: { ...roll.check, total } } };
}
