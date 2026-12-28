/** The bar at the foot of a phone. Table, Story and Sheet are views. Dice and Things open a drawer over the table. */
import { h } from 'preact';
import { unreadChatSignal } from '../notify/unread-chat.js';
import { useLetters } from './Letters.jsx';
import { VIEW } from './things.js';

const LABELS = { [VIEW.TABLE]: 'Table', [VIEW.STORY]: 'Story', [VIEW.SHEET]: 'Sheet', [VIEW.DICE]: 'Dice', [VIEW.THINGS]: 'Things' };
const TOUR = { [VIEW.SHEET]: { 'data-tour': 'sheet' }, [VIEW.DICE]: { 'data-tour': 'dice' }, [VIEW.THINGS]: { 'data-tour': 'things' } };
const DRAWERS = /** @type {string[]} */ ([VIEW.DICE, VIEW.THINGS]);

/** @param {{ ui: any, view: string, locked?: string[], onView: (view: string) => void }} props `locked`: views a guide keeps back */
export function PhoneNav({ ui, view, locked = [], onView }) {
  const unread = unreadChatSignal.value;
  // The letter lies on the Table pane, so it is out of sight from the others.
  const waiting = useLetters(ui).letters.length;
  return h('nav', { class: 'phone-nav', 'aria-label': 'Main views' }, Object.keys(LABELS).filter((id) => !locked.includes(id)).map((id) => {
    const label = LABELS[id];
    const count = id === VIEW.STORY ? unread : id === VIEW.TABLE && (view === VIEW.STORY || view === VIEW.SHEET) ? waiting : 0;
    const note = id === VIEW.STORY ? `${unread} unread` : `${waiting} ${waiting === 1 ? 'letter' : 'letters'} waiting`;
    return h('button', {
      key: id, type: 'button', 'data-view': id, ...TOUR[id], onClick: () => onView(id),
      'aria-label': count > 0 ? `${label}, ${note}` : undefined,
      ...(DRAWERS.includes(id) ? { 'aria-expanded': String(id === view) } : id === view ? { 'aria-current': 'page' } : {}),
    }, [h('span', { key: 'picture', class: 'phone-nav__picture', 'aria-hidden': 'true' }), label, count > 0 && h('span', { key: 'count', class: 'menu-badge', 'aria-hidden': 'true' }, count > 9 ? '9+' : String(count))]);
  }));
}
