/**
 * The character sheet, a printed form on loose paper. It opens whenever something asks for one of its
 * tabs, and floats over the table, which stays in use. The tabs that hold a
 * list of people open People instead. On a phone it is a view of its own.
 */
import { h } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { charactersSignal } from '../../state/signals.js';
import { activeTabSignal, fullSheetOpenSignal, selectedCharacterIdSignal, selectedTokenSignal } from '../../state/ui-signals.js';
import { TABS } from '../../utils/constants.js';
import { RightCompanion } from '../RightCompanion.jsx';
import { useFloatingPanel } from '../hooks/use-floating-panel.js';
import { PeoplePaper } from './PeoplePaper.jsx';
import { selectedTokenPlace, sheetPlace } from './sheet-place.js';
import './full-sheet.css';

/** Where the user last moved the sheet. It holds until a reload. */
let movedTo = /** @type {{ x: number, y: number } | null} */ (null);

/** Whether the full sheet is open. Opens via tab-navigation.switchTab. */
export function useFullSheet() {
  useLayoutEffect(() => {
    fullSheetOpenSignal.value = false;
    return () => { fullSheetOpenSignal.value = false; };
  }, []);
  return fullSheetOpenSignal.value;
}

const close = () => { fullSheetOpenSignal.value = false; };

/** The map and the surface up to the story, or the whole window while no map is down. */
function roomFor(panel) {
  const surface = panel.closest('.table-surface');
  const map = surface?.querySelector('.almanac-map')?.getBoundingClientRect();
  if (!map) return { left: 0, right: window.innerWidth, top: 0 };
  const story = surface.querySelector('.notebook')?.getBoundingClientRect();
  return { left: map.left, right: story && story.left > map.left ? story.left : map.right, top: map.top };
}

/** @param {{ ui: any, phone?: boolean }} props */
export function FullSheet({ ui, phone = false }) {
  const ref = useRef(/** @type {HTMLElement | null} */ (null));
  const { place, dragProps, onHandleKeyDown } = useFloatingPanel(ref, { onMove: (pos) => { movedTo = pos; } });
  useLayoutEffect(() => {
    const panel = ref.current;
    const opener = /** @type {HTMLElement | null} */ (document.activeElement);
    if (!phone) place(movedTo ?? sheetPlace({ width: panel.offsetWidth }, roomFor(panel), selectedTokenPlace(ui)));
    // A token picked on the map keeps the arrow keys on the map.
    if (!opener?.closest('.almanac-map')) panel.focus();
    return () => {
      if (panel.contains(document.activeElement)) {
        if (opener?.isConnected) opener.focus();
        else /** @type {HTMLElement | null} */ (document.querySelector('.campaign-plate__name'))?.focus();
      }
    };
  }, []);
  const onKeyDown = (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    close();
  };
  charactersSignal.value; selectedCharacterIdSignal.value; selectedTokenSignal.value;
  const nobody = activeTabSignal.value === TABS.SHEET && !ui.state.getCurrentCharacter();
  return h('div', {
    class: 'full-sheet', ref, role: 'dialog', 'aria-label': 'Full sheet', tabindex: -1, onKeyDown,
  }, [
    !phone && h('button', {
      key: 'move', type: 'button', class: 'full-sheet__move', 'aria-label': 'Drag to move, or use the arrow keys', ...dragProps, onKeyDown: onHandleKeyDown,
    }),
    !phone && h('button', {
      key: 'close', type: 'button', class: 'full-sheet__close', 'aria-label': 'Close sheet', title: 'Close', onClick: close,
    }, '×'),
    nobody ? h('div', { key: 'people', class: 'cbody' }, h(PeoplePaper, { ui })) : h(RightCompanion, { ui, bare: true, key: 'body' }),
  ]);
}
