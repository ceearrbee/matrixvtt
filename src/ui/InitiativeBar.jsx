import { h } from 'preact';
import { initiativeSignal, activeMapIdSignal } from '../state/signals.js';
import { CombatInitiativeStrip } from './CombatInitiativeStrip.jsx';

export function StartCombatButton({ ui, class: className = 'dbt dbt--sm' }) {
  return h('button', {
    id: 'start-combat-btn',
    'data-tour': 'start-combat',
    class: className,
    'aria-label': 'Start combat',
    title: 'Start combat',
    onClick: () => ui.rollInitiative(),
  }, 'Start combat');
}

/** @param {{ ui: any, Card?: any, inFolder?: boolean }} props `inFolder` leaves the controls to the table around it. */
export function InitiativeBar({ ui, Card = null, inFolder = false }) {
  initiativeSignal.value; activeMapIdSignal.value;

  const { active } = ui.state.initiative;

  // Active combat always uses the slim map-edge strip; when combat is
  // inactive, the GM keeps a single Start combat affordance while a map
  // or tokens are present.
  if (active) return h(CombatInitiativeStrip, { ui, Card, inFolder });

  const isGM = ui.state.isGM();
  if (!isGM || inFolder) return null;
  const hasMap = !!activeMapIdSignal.value || !!ui.state?.map || (ui.state?.tokens?.size > 0) || (ui.state?.maps === undefined && !('maps' in (ui.state ?? {})));
  if (!hasMap) return null;
  return h('div', { class: 'initiative-idle' }, h(StartCombatButton, { ui }));
}
