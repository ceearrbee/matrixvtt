/** The first-use hints of the Table look, mounted once in its shell. */
import { h } from 'preact';
import { useEffect } from 'preact/hooks';
import { initiativeSignal, npcsSignal, tokensSignal } from '../../../state/signals.js';
import { selectedNPCIdSignal, selectedTokenSignal } from '../../../state/ui-signals.js';
import { ENTITY_TYPES } from '../../../utils/constants.js';
import { HintRunner } from '../../FirstUseHints.jsx';
import { markHintSeen } from '../../tool-hints.js';
import { tourRunningSignal } from '../../tour/tour-state.js';
import { phonePane } from '../phone-panes.js';
import { seatEntity, seatToken, turnBeads } from '../seat.js';
import { mapHintFor, tableHintsTriggered, tableHintSteps } from './table-hints.js';

export function TableHints({ ui, arrival, phone, hasMap, fogOpen, quiet = false }) {
  npcsSignal.value; tokensSignal.value; selectedTokenSignal.value; selectedNPCIdSignal.value;
  const userId = ui.widgetManager?.userId ?? null;
  const isGM = ui.state.isGM();
  const entity = seatEntity(ui.state);
  const initiative = initiativeSignal.value;
  const touring = tourRunningSignal.value;

  useEffect(() => {
    if (touring && hasMap) markHintSeen(userId, mapHintFor(isGM));
  }, [touring]);

  return h(HintRunner, {
    ui, arrival, quiet, pane: phonePane(),
    wanted: tableHintsTriggered({
      isGM, fogOpen, mapDown: hasMap,
      ownToken: !isGM && hasMap && seatToken(ui.state, entity)?.map_id === ui.state.map.id,
      combatActive: initiative.active === true,
      npcSelected: entity?.type === ENTITY_TYPES.NPC,
    }),
    stepsFor: (id) => tableHintSteps(id, { phone, beads: turnBeads(ui.state, initiative, false).length > 0 }),
  });
}
