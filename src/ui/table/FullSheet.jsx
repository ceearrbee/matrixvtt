/**
 * The full sheet, with the party and creature lists. It lies over the
 * notebook and opens whenever something asks for one of its tabs.
 */
import { h } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { companionCollapsedSignal } from '../../state/ui-signals.js';
import { RightCompanion } from '../RightCompanion.jsx';

/** Whether the full sheet is open. It starts closed and opens on every ui.switchTab. */
export function useFullSheet(ui) {
  // The signal starts out open for Classic, so the first render must not trust it.
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    setReady(true);
    const { switchTab } = ui;
    companionCollapsedSignal.value = true;
    ui.switchTab = (...args) => {
      companionCollapsedSignal.value = false;
      return switchTab?.(...args);
    };
    return () => {
      ui.switchTab = switchTab;
      companionCollapsedSignal.value = false;
    };
  }, [ui]);
  return ready && !companionCollapsedSignal.value;
}

const close = () => { companionCollapsedSignal.value = true; };

export function FullSheet({ ui }) {
  const ref = useRef(/** @type {HTMLElement | null} */ (null));
  useLayoutEffect(() => {
    const panel = ref.current;
    const opener = /** @type {HTMLElement | null} */ (document.activeElement);
    // A token picked on the map keeps the arrow keys on the map.
    if (!opener?.closest('.almanac-map')) panel?.focus();
    return () => { if (panel?.contains(document.activeElement)) opener?.focus(); };
  }, []);
  const onKeyDown = (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    close();
  };
  return h('div', { class: 'full-sheet table-paper', ref, tabindex: -1, onKeyDown }, [
    h('button', { type: 'button', class: 'dbt dbt--sm full-sheet__close', onClick: close }, 'Close sheet'),
    h(RightCompanion, { ui, bare: true }),
  ]);
}
