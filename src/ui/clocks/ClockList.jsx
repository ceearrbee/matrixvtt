/** The clocks the GM has chosen to show, read only. Players and Classic's header both use it. */
import { h } from 'preact';
import { clocksSignal } from '../../state/signals.js';
import { clockLabel } from './clock-pie.js';
import { ClockFace } from './ClockFace.jsx';

export function ClockList() {
  const shown = [...clocksSignal.value.values()].filter((clock) => !clock.gm_only);
  if (shown.length === 0) return null;
  return h('ul', {
    class: 'clock-list', 'aria-label': 'Clocks',
    style: 'display:flex;flex-wrap:wrap;gap:var(--space-sm);list-style:none;margin:0;padding:0;',
  }, shown.map((clock) => h('li', {
    key: clock.id, title: clockLabel(clock), style: 'display:flex;align-items:center;gap:var(--space-xs);',
  }, [
    h(ClockFace, { clock, size: 22, key: 'face' }),
    h('span', { class: 'muted-small', key: 'name' }, clock.name),
  ])));
}
