import { h } from 'preact';
import { pendingPlacementSignal } from '../state/signals.js';
import { oneShotMapModeSignal } from '../state/ui-signals.js';
import { cancelOneShotMapMode, getActiveOneShotPrompt } from '../map/one-shot-mode.js';

export function OneShotModeBanner({ ui }) {
  const active = getActiveOneShotPrompt(pendingPlacementSignal.value, oneShotMapModeSignal.value);
  if (!active) return null;

  return h('div', {
    class: 'map-hint map-mode-banner',
    role: 'status',
    'data-one-shot-mode': active.kind,
  }, [
    h('span', { class: 'map-mode-banner__text' }, active.prompt),
    h('button', {
      type: 'button',
      class: 'dbt dbt--sm',
      onClick: () => cancelOneShotMapMode(ui),
    }, 'Cancel'),
  ]);
}
