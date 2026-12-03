import { h } from 'preact';
import { viewAsPlayerSignal } from '../state/ui-signals.js';
import { EyeIcon } from './icons/index.jsx';
import { ToolButton } from './toolbar/ToolButton.jsx';

const TIP = 'View as player: fog at full strength, GM-only layers, pins, walls and hidden tokens left out';

export function ViewAsPlayerToggle({ labels = false }) {
  const on = viewAsPlayerSignal.value;
  return h(ToolButton, {
    labels, label: 'View as player', active: on, icon: h(EyeIcon, {}), id: 'view-as-player', 'data-tour': 'view-as-player',
    'aria-pressed': String(on), 'aria-label': 'View as player', 'data-tooltip': TIP, title: TIP,
    onClick: (e) => { e.stopPropagation(); viewAsPlayerSignal.value = !on; },
  });
}
