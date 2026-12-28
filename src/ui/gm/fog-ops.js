/**
 * Fog-of-war singleton writes. Toggle / reveal-all /
 * hide-all share the same GM guard + optimistic-write-with-rollback
 * shape: snapshot prev fog → writer call → restore prev on failure.
 */

import { VTTError, ErrorType, showErrorNotification } from '../../utils/errorHandling.js';
import { confirmAsync } from '../confirm-dialogs.jsx';
import { EVENT_TYPES } from '../../utils/constants.js';
import { FOG_MODES } from '../../utils/ui-constants.js';
import { denyIfNotGM } from './permission-guard.js';

async function _writeFog(ui, nextFog, errorMsg) {
  const prevFog = ui.state.fog;
  ui.state.cancelDebouncedSend(EVENT_TYPES.FOG, '');
  try {
    await ui.state.updateFog(nextFog);
  } catch (error) {
    ui.state.fog = prevFog;
    showErrorNotification(new VTTError(ErrorType.STATE_WRITE, errorMsg, error));
  }
}

const REVEAL_QUESTION = 'Reveal the entire map to every player? This shows all cells at once.';

async function _setFogMode(ui, mode) {
  await _writeFog(ui, { ...ui.state.fog, mode }, 'Failed to toggle fog of war');
  ui._toast?.(`Fog of war: ${mode === FOG_MODES.HIDDEN ? 'on' : 'off'}`, 'success');
}

export async function toggleFog(ui) {
  if (denyIfNotGM(ui, 'only GM can toggle fog', 'Fog of war is managed by GMs only. Ask a GM to toggle it.')) return;
  if (ui.state.fog.mode !== FOG_MODES.HIDDEN) return _setFogMode(ui, FOG_MODES.HIDDEN);
  return confirmAsync(
    `${REVEAL_QUESTION} Turning fog on again covers what was covered before.`,
    () => _setFogMode(ui, FOG_MODES.VISIBLE),
    { title: 'Reveal entire map', confirmText: 'Turn fog off', confirmClass: 'dbt--danger' }
  );
}

export async function revealAllFog(ui) {
  if (denyIfNotGM(ui, 'only GM can reveal fog', 'Revealing fog is a GM action. Ask a GM in this room.')) return;
  if (!ui.state.map) return;
  return confirmAsync(
    `${REVEAL_QUESTION} It is hard to undo without covering the map again.`,
    async () => {
      const revealed = [];
      for (let col = 0; col < ui.state.map.width_cells; col++) {
        for (let row = 0; row < ui.state.map.height_cells; row++) {
          revealed.push(`${col},${row}`);
        }
      }
      await _writeFog(ui, { mode: FOG_MODES.HIDDEN, revealed }, 'Failed to reveal fog of war');
      ui._toast?.('Fog cleared - entire map is visible to players.', 'success');
    },
    { title: 'Reveal entire map', confirmText: 'Reveal all fog', confirmClass: 'dbt--danger' }
  );
}

export async function hideAllFog(ui) {
  if (denyIfNotGM(ui, 'only GM can hide fog', 'Hiding fog is a GM action. Ask a GM in this room.')) return;
  return confirmAsync(
    'Hide the entire map from players? This re-fogs every cell.',
    async () => {
      await _writeFog(ui, { mode: FOG_MODES.HIDDEN, revealed: [] }, 'Failed to hide fog of war');
      ui._toast?.('Fog applied - map is hidden from players.', 'success');
    },
    { title: 'Hide entire map', confirmText: 'Hide all fog', confirmClass: 'dbt--danger' }
  );
}
