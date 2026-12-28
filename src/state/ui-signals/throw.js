import { signal } from '@preact/signals';

/**
 * The last throw on this client. Points can still be spent on it after its
 * dice are gone. `count` tells a new throw from a changed total.
 * @type {import('@preact/signals').Signal<{ roll: any, count: number } | null>}
 */
export const lastThrowSignal = signal(null);

/** The last public throw of someone else, with `who` threw it and their token's `color`. */
export const othersThrowSignal = signal(/** @type {{ roll: any, count: number } | null} */ (null));

/** The colour this person chose for their dice, or null to go by their token. */
export const diceColorSignal = signal(/** @type {string | null} */ (null));

export function showThrow(roll) {
  lastThrowSignal.value = { roll, count: (lastThrowSignal.value?.count ?? 0) + 1 };
}

export function showOthersThrow(roll) {
  othersThrowSignal.value = { roll, count: (othersThrowSignal.value?.count ?? 0) + 1 };
}
