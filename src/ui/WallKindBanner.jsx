import { h } from 'preact';
import { activeMapToolSignal, drawsDoorsSignal } from '../state/ui-signals.js';

const KINDS = Object.freeze([{ name: 'Wall', doors: false }, { name: 'Door', doors: true }]);

/** What the wall tool draws, over the top of the map for as long as it is in hand. */
export function WallKindBanner() {
  if (activeMapToolSignal.value !== 'wall') return null;
  return h('div', { class: 'map-hint map-mode-banner wall-kinds', role: 'group', 'aria-label': 'What to draw' }, [
    h('span', { key: 'text' }, 'Draw a'),
    KINDS.map(({ name, doors }) => {
      const on = drawsDoorsSignal.value === doors;
      return h('button', {
        key: name, type: 'button', class: `dbt dbt--sm${on ? ' btn-primary' : ''}`, 'aria-pressed': String(on),
        onClick: () => { drawsDoorsSignal.value = doors; },
      }, name);
    }),
  ]);
}
