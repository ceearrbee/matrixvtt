/** Whether the guide of the Table look is open. The menus open it, and its host draws it. */
import { signal } from '@preact/signals';

export const guideOpenSignal = signal(false);
/** The topic whose control is being pointed at, while the guide steps aside. */
export const guideShowingSignal = signal(/** @type {any} */ (null));

export function openGuide() {
  guideOpenSignal.value = true;
}

export function closeGuide() {
  guideOpenSignal.value = false;
  guideShowingSignal.value = null;
}
