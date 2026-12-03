import { h } from 'preact';
import { initiativeSignal, activeMapIdSignal } from '../state/signals.js';
import { CombatInitiativeStrip } from './CombatInitiativeStrip.jsx';
import { StartCombatIcon } from './icons/index.jsx';

export function InitiativeBar({ ui }) {
  initiativeSignal.value; activeMapIdSignal.value;

  const { active } = ui.state.initiative;

  // Active combat always uses the slim map-edge strip; when combat is
  // inactive, the GM keeps a single Start combat affordance while a map
  // or tokens are present.
  if (active) return h(CombatInitiativeStrip, { ui });

  const isGM = ui.state.isGM();
  if (!isGM) return null;
  const hasMap = !!activeMapIdSignal.value || !!ui.state?.map || (ui.state?.tokens?.size > 0) || (ui.state?.maps === undefined && !('maps' in (ui.state ?? {})));
  if (!hasMap) return null;
  return h('div', { class: 'initiative-idle' },
    h('button', {
      id: 'start-combat-btn',
      class: 'dbt dbt--sm',
      'aria-label': 'Start combat',
      title: 'Start combat',
      onClick: () => ui.rollInitiative(),
    }, [h(StartCombatIcon, {}), ' Start combat']),
  );
}
