/**
 * Table phase (narrative or combat).
 * Local to this client; none of it round-trips through Matrix.
 */

import { signal } from '@preact/signals';
import { UI_MODES } from '../../utils/constants.js';

/**
 * Table phase - the shared fiction state, 'narrative' | 'combat'. Driven
 * by initiative (combat when an order is active), overridable, and
 * suggested across the table by the GM. Persisted per-(user, room).
 */
export const tablePhaseSignal = signal(/** @type {'narrative' | 'combat'} */ (UI_MODES.NARRATIVE));

/** Session-only: did the user manually set the phase? Suppresses auto-switch. */
export const phaseManuallyOverriddenSignal = signal(false);
