/** The bar at the foot of a phone: the table, the book, and your sheet or screen. */
import { h } from 'preact';
import { unreadChatSignal } from '../notify/unread-chat.js';
import { phonePane, showPane } from './phone-panes.js';
import { useLetters } from './Letters.jsx';

export function PhoneNav({ ui, isGM }) {
  const active = phonePane();
  const unread = unreadChatSignal.value;
  // The letter lies on the Table pane, so it is out of sight from the others.
  const waiting = useLetters(ui).letters.length;
  const panes = /** @type {[import('./phone-panes.js').PhonePane, string][]} */ ([
    ['table', 'Table'], ['book', 'Book'], ['mine', isGM ? 'Screen' : 'Sheet'],
  ]);
  return h('nav', { class: 'phone-nav table-plastic', 'aria-label': 'Main views' }, panes.map(([pane, label]) => {
    const count = pane === 'book' ? unread : pane === 'table' && active !== 'table' ? waiting : 0;
    const note = pane === 'book' ? `${unread} unread` : `${waiting} ${waiting === 1 ? 'letter' : 'letters'} waiting`;
    return h('button', {
      key: pane, type: 'button', onClick: () => showPane(pane),
      'aria-label': count > 0 ? `${label}, ${note}` : label,
      ...(pane === active ? { 'aria-current': 'page' } : {}),
    }, [label, count > 0 && h('span', { class: 'menu-badge', 'aria-hidden': 'true' }, count > 9 ? '9+' : String(count))]);
  }));
}
