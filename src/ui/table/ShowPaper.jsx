/**
 * Maps and handouts behind the screen. Look opens a map for the GM alone.
 * Put down and Show give it to everyone, as does dragging it past the screen.
 * Give hands a handout to one player, as does dropping it on their name card.
 */
import { h } from 'preact';
import { fogSignal, handoutsSignal, mapsSignal, previewMapIdSignal, roomMapIdSignal, roomMembersSignal } from '../../state/signals.js';
import { FOG_MODES } from '../../utils/ui-constants.js';
import { MapThumb } from '../maps/MapThumb.jsx';
import { readersText, readersValue } from '../handout-readers.js';
import { showGiveHandout } from './GiveHandout.jsx';
import { giveHandout, putMapAway, putMapDown, showHandout, takeBackHandout } from './show-item.js';

const inFog = (id) => (fogSignal.value.get(id)?.mode ?? FOG_MODES.HIDDEN) === FOG_MODES.HIDDEN;

function Row({ name, status, picture = null, onOpen = null, drag = null, actions }) {
  return h('li', { class: 'show-row', ...drag }, [
    picture,
    h('span', { class: 'show-row__what' }, [
      onOpen ? h('button', { type: 'button', class: 'show-row__name', onClick: onOpen }, name) : h('b', { class: 'show-row__name' }, name),
      h('small', null, status),
    ]),
    // Keyed by place, so the button a press turns into (Look, Stop looking) keeps focus.
    ...actions.map(([label, run, spoken = label], i) => h('button', {
      key: i, type: 'button', class: 'dbt dbt--sm', 'aria-label': `${spoken} ${name}`, onClick: run,
    }, label)),
  ]);
}

function mapRow(ui, dragProps, id, map) {
  const name = map.name || 'Untitled map';
  const down = () => putMapDown(ui, id);
  const picture = h(MapThumb, { map });
  if (id === roomMapIdSignal.value) {
    return h(Row, { key: id, name, picture, status: 'Everyone sees it', actions: [['Put away', () => putMapAway(ui)]] });
  }
  const looking = id === previewMapIdSignal.value;
  return h(Row, {
    key: id, name, picture, drag: dragProps(name, down),
    status: looking ? 'Only you see it' : inFog(id) ? 'In fog' : 'No fog',
    actions: [
      looking
        ? ['Stop looking', () => ui.state.previewMap(null), 'Stop looking at']
        : ['Look', () => ui.state.previewMap(id), 'Look at'],
      ['Put down', down],
    ],
  });
}

function handoutRow(ui, dragProps, id, handout) {
  const name = handout.title || 'Untitled handout';
  const show = () => showHandout(ui, id);
  const out = readersValue(handout) !== '';
  return h(Row, {
    key: id, name, onOpen: () => ui.openDoc('handout', id), 
    drag: out ? null : dragProps(name, show, (userId) => giveHandout(ui, id, userId)),
    status: readersText(ui, handout),
    actions: out
      ? [['Take back', () => takeBackHandout(ui, id)]]
      : [['Show', show], ['Give', () => showGiveHandout(ui, id, name)]],
  });
}

export function ShowPaper({ ui, dragProps }) {
  mapsSignal.value; handoutsSignal.value; roomMembersSignal.value;
  return h('section', { class: 'gm-paper table-paper', 'data-tour': 'show-paper', 'aria-label': 'Maps and handouts' }, [
    h('h2', { class: 'gm-paper__title' }, 'Maps and handouts'),
    h('ul', { class: 'show-list' }, [
      ...[...ui.state.maps].map(([id, map]) => mapRow(ui, dragProps, id, map)),
      ...[...ui.state.handouts].map(([id, handout]) => handoutRow(ui, dragProps, id, handout)),
    ]),
    h('div', { class: 'gm-paper__links' }, [
      h('button', { type: 'button', class: 'sheet-card__full', onClick: () => ui.openMapsPanel() }, 'Add or edit maps'),
      h('button', { type: 'button', class: 'sheet-card__full', onClick: () => ui.showHandoutForm() }, 'Add a handout'),
    ]),
  ]);
}
