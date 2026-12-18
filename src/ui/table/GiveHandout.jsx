/** Pick the one player a handout is for. Dragging it onto a name card does the same. */
import { h } from 'preact';
import { Avatar } from '../Avatar.jsx';
import { Modal } from '../Modal.jsx';
import { openModal } from '../modal-host.js';
import { PRIVATE_HANDOUT_NOTICE, handoutPlayers } from '../handout-readers.js';
import { giveHandout } from './show-item.js';

export function showGiveHandout(ui, id, title) {
  const players = handoutPlayers(ui);
  openModal((close) => h(Modal, { id: 'give-handout-modal', title: `Give ${title} to`, maxWidth: '360px', autoFocusSelector: '.give-list__player', onClose: close }, [
    players.length === 0 && h('p', null, 'No player has joined this room yet.'),
    h('ul', { class: 'give-list' }, players.map(({ userId, name, character }) => h('li', { key: userId },
      h('button', { type: 'button', class: 'give-list__player', onClick: () => { close(); giveHandout(ui, id, userId); } }, [
        h(Avatar, { name, size: 28 }),
        h('span', null, [name, character && h('small', null, character)]),
      ])))),
    h('p', { class: 'form-hint' }, `Only that player sees it here. ${PRIVATE_HANDOUT_NOTICE}`),
  ]));
}
