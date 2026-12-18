import { h } from 'preact';
import { viewAsPlayerSignal } from '../state/ui-signals.js';
import { EyeIcon } from './icons/index.jsx';
import { ToolButton } from './toolbar/ToolButton.jsx';

const TIP = 'Player view: the map as your players see it, with fog at full strength, GM-only layers, pins, walls and hidden tokens left out';

export function ViewAsPlayerToggle({ labels = false }) {
  const on = viewAsPlayerSignal.value;
  return h(ToolButton, {
    labels, label: 'Player view', active: on, icon: h(EyeIcon, {}), id: 'view-as-player', 'data-tour': 'view-as-player',
    'aria-pressed': String(on), 'aria-label': 'Player view', 'data-tooltip': TIP, title: TIP,
    onClick: (e) => { e.stopPropagation(); viewAsPlayerSignal.value = !on; },
  });
}
