/**
 * The map's tools as a folder against the left edge: category tabs stick out of
 * its right side and the open tab's controls lie on a paper sheet inside. A tab
 * the moment calls for (the selected token, your turn) opens by itself.
 */
import { h } from 'preact';
import { useEffect, useLayoutEffect, useReducer } from 'preact/hooks';
import { charactersSignal, initiativeSignal, tokensSignal } from '../../state/signals.js';
import { activeMapToolSignal, selectedTokenIdsSignal, selectedTokenSignal } from '../../state/ui-signals.js';
import { pickClickedTool } from '../toolbar/map-tool-buttons.jsx';
import { useToolbarLabels } from '../toolbar-labels.js';
import { TAB, folderStep, folderTabs, shortName, startFolder } from './edge-folder.js';
import { seatEntity } from './seat.js';
import { isAreaLocked } from '../guides/guide-view.js';
import { DrawSheet, FightSheet, MapSheet, MoreSheet, PlaySheet } from './FolderSheets.jsx';
import { MeSheet, TokenSheet, TurnSheet } from './FolderMoments.jsx';
import './edge-folder.css';

const PANEL_ID = 'edge-folder-panel';
const tabId = (id) => `edge-folder-tab-${id}`;

// A tab the guide and the hints point at, by what it holds.
const tourOf = (id, fighting) => ({
  [TAB.PLAY]: 'map-tools', [TAB.MAP]: 'map-add', [TAB.FIGHT]: fighting ? 'combat-actions' : 'start-combat',
})[id];

/** Arrow keys move between the tabs, Home and End go to the ends. Enter and Space press the tab. */
function moveAmongTabs(e) {
  const tabs = [...e.currentTarget.querySelectorAll('[role="tab"]')];
  const at = tabs.indexOf(/** @type {any} */ (document.activeElement));
  const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  tabs[(to + tabs.length) % tabs.length]?.focus();
}

function Sheet({ id, ui, isGM, labels, token, entity, fogOpen, onFogOpen }) {
  switch (id) {
    case TAB.TOKEN: return h(TokenSheet, { ui, isGM, token });
    case TAB.ME: return h(MeSheet, { ui, entity });
    case TAB.TURN: return h(TurnSheet, { ui });
    case TAB.MAP: return h(MapSheet, { ui, labels, fogOpen, onFogOpen });
    case TAB.DRAW: return h(DrawSheet, { ui, isGM, labels });
    case TAB.FIGHT: return h(FightSheet, { ui });
    case TAB.MORE: return h(MoreSheet, { ui });
    default: return h(PlaySheet, { ui, isGM, labels });
  }
}

export function EdgeFolder({ ui, isGM, fogOpen, onFogOpen }) {
  charactersSignal.value; tokensSignal.value;
  const fighting = initiativeSignal.value.active === true;
  const labels = useToolbarLabels();
  const token = isGM ? tokensSignal.value.get(selectedTokenSignal.value) : null;
  const entity = isGM ? null : seatEntity(ui.state);
  const grouped = selectedTokenIdsSignal.value.size > 1;
  const fightLocked = isAreaLocked(ui, 'combat');
  const tabs = folderTabs({
    isGM, tokenLabel: token ? (grouped ? 'Group' : shortName(token.name)) : null,
    hasCharacter: !!entity, myTurn: !isGM && fighting && ui._isMyCombatTurn?.() === true,
  }).filter((t) => !fightLocked || (t.id !== TAB.FIGHT && t.id !== TAB.TURN));
  const [state, dispatch] = useReducer(folderStep, undefined, startFolder);
  const moment = tabs.find((t) => t.moment)?.id ?? null;
  useLayoutEffect(() => { dispatch({ type: 'moment', id: moment }); }, [moment]);
  // A tool left in hand would outlive the map that it was for.
  useEffect(() => () => { activeMapToolSignal.value = 'pointer'; }, []);
  const open = tabs.some((t) => t.id === state.open) ? state.open : TAB.PLAY;

  return h('div', { class: 'edge-folder', style: { '--tabs': tabs.length } }, [
    h('div', {
      key: 'tabs', class: 'edge-folder__tabs', role: 'tablist', 'aria-orientation': 'vertical', 'aria-label': 'Map tools',
      onKeyDown: moveAmongTabs,
    }, tabs.map(({ id, label }) => {
      const fresh = state.fresh === id;
      return h('button', {
        key: id, id: tabId(id), type: 'button', role: 'tab', class: `edge-folder__tab${fresh ? ' edge-folder__tab--fresh' : ''}`,
        'aria-selected': String(id === open), tabIndex: id === open ? 0 : -1, 'data-tour': tourOf(id, fighting),
        ...(id === open ? { 'aria-controls': PANEL_ID } : {}),
        onClick: () => dispatch({ type: 'pick', id }),
      }, [h('span', { class: 'edge-folder__label', key: 'label' }, label), fresh && h('span', { class: 'sr-only', key: 'new' }, ', new')]);
    })),
    h('div', {
      key: 'sheet', id: PANEL_ID, class: 'edge-folder__sheet', role: 'tabpanel', 'aria-labelledby': tabId(open),
      onClick: pickClickedTool(ui),
    }, h(Sheet, { key: open, id: open, ui, isGM, labels, token, entity, fogOpen, onFogOpen })),
  ]);
}
