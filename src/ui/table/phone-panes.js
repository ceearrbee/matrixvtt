/**
 * The two phone panes of the Table look. They share Classic's pane signal,
 * so a look change keeps the pane and the unread count needs no second source.
 * The sheet, the dice and the things open over them.
 */
import { fullSheetOpenSignal, mobilePaneSignal, mobilePaneChosenSignal } from '../../state/ui-signals.js';

const PANE_OF = /** @type {const} */ ({ map: 'table', chat: 'book', journal: 'book', panel: 'table' });
const SIGNAL_OF = /** @type {const} */ ({ table: 'map', book: 'chat' });

/** @typedef {'table' | 'book'} PhonePane */

/** @returns {PhonePane} */
export function phonePane() {
  const picked = mobilePaneSignal.value;
  return mobilePaneChosenSignal.value ? PANE_OF[picked] : 'table';
}

/** @param {PhonePane} pane */
export function showPane(pane) {
  fullSheetOpenSignal.value = false;
  mobilePaneChosenSignal.value = true;
  mobilePaneSignal.value = SIGNAL_OF[pane];
}
