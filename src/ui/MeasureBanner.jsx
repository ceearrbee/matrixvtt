import { h } from 'preact';
import { activeMapToolSignal, measuredSignal } from '../state/ui-signals.js';
import { continueMeasure } from '../map/input/measure.js';
import { isCoarsePointer } from '../utils/pointer.js';

/** While a measured line lies on the map, it can go on from its end. */
export function MeasureBanner({ ui }) {
  if (activeMapToolSignal.value !== 'measure' || !measuredSignal.value) return null;
  return h('div', { class: 'map-hint map-mode-banner' }, [
    h('span', { key: 'text' }, isCoarsePointer() ? 'Measure on from here.' : 'Shift+click measures on from here.'),
    h('button', { key: 'add', type: 'button', class: 'dbt dbt--sm', onClick: () => continueMeasure(ui.mapRenderer) }, 'Add point'),
  ]);
}
