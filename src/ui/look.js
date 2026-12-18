import { LOOKS } from '../utils/ui-constants.js';
import { lookSignal, themeSignal } from '../state/ui-signals.js';

// Table has no version of these themes yet, so they open Classic.
const CLASSIC_ONLY_THEMES = ['high-contrast', 'nondescript'];

/** The look to show, given the stored setting and the active theme. */
export function activeLook(setting, theme) {
  if (CLASSIC_ONLY_THEMES.includes(theme)) return LOOKS.CLASSIC;
  return setting === LOOKS.CLASSIC ? LOOKS.CLASSIC : LOOKS.TABLE;
}

/** Whether this viewer is in the Table look now. Reads signals. */
export const tableLookOn = () => activeLook(lookSignal.value, themeSignal.value) === LOOKS.TABLE;
