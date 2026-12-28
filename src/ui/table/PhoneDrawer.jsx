/** What lies over the foot of the table on a phone: the dice, the things, or one of them opened. */
import { h } from 'preact';
import { useEffect } from 'preact/hooks';
import { registerOverlayCloser } from '../close-drawer.js';
import { DiceRow } from './DiceRow.jsx';
import { OpenedThing } from './OpenThing.jsx';
import { Shelf } from './Shelf.jsx';
import { VIEW } from './things.js';

/** @param {{ onClose: () => void, children?: any }} props */
function Drawer({ onClose, children }) {
  useEffect(() => registerOverlayCloser(() => { onClose(); return true; }), []);
  return h('div', { class: 'phone-drawer' }, children);
}

/** @param {{ ui: any, thing: string, shelf: object, opened: { onClose: () => void, fogOpen: boolean, onFogOpen: (open: boolean) => void } }} props */
export function PhoneDrawer({ ui, thing, shelf, opened }) {
  if (thing === VIEW.DICE) return h(Drawer, { onClose: opened.onClose, key: thing }, h(DiceRow, { ui, turn: false }));
  if (thing === VIEW.THINGS) return h(Drawer, { onClose: opened.onClose, key: thing }, h(Shelf, { ui, phone: true, thing, .../** @type {any} */ (shelf) }));
  return h(OpenedThing, { ui, thing, phone: true, ...opened, key: thing });
}
