/**
 * The three phone panes of the Table look. They share Classic's pane signal,
 * so a look change keeps the pane and the unread count needs no second source.
 */
import { mobilePaneSignal, mobilePaneChosenSignal } from '../../state/ui-signals.js';

const PANE_OF = /** @type {const} */ ({ map: 'table', chat: 'book', journal: 'book', panel: 'mine' });
const SIGNAL_OF = /** @type {const} */ ({ table: 'map', book: 'chat', mine: 'panel' });

/** @typedef {'table' | 'book' | 'mine'} PhonePane */

/** @returns {PhonePane} */
export function phonePane() {
  const picked = mobilePaneSignal.value;
  return mobilePaneChosenSignal.value ? PANE_OF[picked] : 'table';
}

/** @param {PhonePane} pane */
export function showPane(pane) {
  mobilePaneChosenSignal.value = true;
  mobilePaneSignal.value = SIGNAL_OF[pane];
}
