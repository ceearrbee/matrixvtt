/** The strip across the top of both looks while the game is paused. pause.js reads it out. */
import { h } from 'preact';
import { ACTION_TYPES } from '../utils/constants.js';
import { pauseSignal } from '../state/ui-signals.js';
import { sendPause } from './pause.js';

export function PauseStrip({ ui }) {
  if (!pauseSignal.value.paused) return null;
  return h('div', { class: 'pause-strip', role: 'region', 'aria-label': 'Pause' }, [
    h('strong', { key: 'text' }, 'The game is paused'),
    ui.state.isGM()
      ? h('button', { key: 'resume', type: 'button', class: 'dbt btn-primary', onClick: () => sendPause(ui, ACTION_TYPES.RESUME) }, 'Resume')
      : h('span', { key: 'wait' }, 'The GM can resume it.'),
  ]);
}
