/** A clock as a pie: filled wedges are solid, empty ones outlined. Read aloud as "Name: 3 of 6". */
import { h } from 'preact';
import { clockSlices, clockLabel } from './clock-pie.js';

const FILLED = 'fill:var(--color-text-warning);stroke:var(--color-border-primary);stroke-width:1.5;';
const EMPTY = 'fill:var(--color-background-secondary);stroke:var(--color-border-primary);stroke-width:1.5;';

export function ClockFace({ clock, size = 40 }) {
  return h('svg', {
    class: 'clock-face', viewBox: '0 0 100 100', width: size, height: size,
    role: 'img', 'aria-label': clockLabel(clock),
  }, clockSlices(clock.segments, clock.filled).map((slice, i) => h('path', {
    key: i, d: slice.d, style: slice.filled ? FILLED : EMPTY,
  })));
}
