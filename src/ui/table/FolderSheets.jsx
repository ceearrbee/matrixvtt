/** The sheets of the edge folder's tool tabs. Each lists the same controls the old tool rail held. */
import { h } from 'preact';
import { initiativeSignal } from '../../state/signals.js';
import { activeMapToolSignal } from '../../state/ui-signals.js';
import { TOOL_GROUPS } from '../../utils/constants.js';
import { ViewAsPlayerToggle } from '../ViewAsPlayerToggle.jsx';
import { DrawingControls } from '../DrawToolbarActions.jsx';
import { StartCombatButton } from '../InitiativeBar.jsx';
import { buildMoreItems } from '../toolbar/more-menu-items.js';
import { toolsIn, mapToolButton, PingButton } from '../toolbar/map-tool-buttons.jsx';
import { FolderRow } from './FolderRow.jsx';
import { MapSetup } from './MapSetup.jsx';

const itemRow = (item) => h(FolderRow, {
  key: item.key, label: item.label, hint: item.hint, title: item.title, danger: item.danger, ...item.attrs, onClick: item.run,
});

export function PlaySheet({ ui, isGM, labels }) {
  const activeTool = activeMapToolSignal.value;
  return [
    ...toolsIn(TOOL_GROUPS.NAVIGATION, isGM).map((t, i) => mapToolButton(t, i, { ui, activeTool, labels })),
    h(PingButton, { key: 'ping', ui, labels }),
  ];
}

export function MapSheet({ ui, labels, fogOpen, onFogOpen }) {
  return [
    h(ViewAsPlayerToggle, { key: 'view', labels }),
    h(MapSetup, { key: 'setup', ui, fogOpen, onFogOpen }),
  ];
}

export function DrawSheet({ ui, isGM, labels }) {
  const activeTool = activeMapToolSignal.value;
  const clear = buildMoreItems(ui, TOOL_GROUPS.DRAWING).find((item) => item.key === 'clear-drawings');
  return [
    ...toolsIn(TOOL_GROUPS.DRAWING, isGM).map((t, i) => mapToolButton(t, i, { ui, activeTool, labels })),
    ...DrawingControls({ ui, activeTool, labels }),
    clear && itemRow(clear),
  ];
}

export function FightSheet({ ui }) {
  if (!initiativeSignal.value.active) return h(StartCombatButton, { ui, class: 'folder-row' });
  return [
    h(FolderRow, { key: 'next', label: 'Next turn', hint: ']', 'data-action': 'next-turn', 'aria-label': 'Next turn', title: 'Next turn (])', onClick: () => ui.nextTurn?.() }),
    h(FolderRow, { key: 'prev', label: 'Previous turn', hint: '[', 'data-action': 'prev-turn', 'aria-label': 'Previous turn', title: 'Previous turn ([)', onClick: () => ui.prevTurn?.() }),
    h(FolderRow, { key: 'end', label: 'End combat', danger: true, 'aria-label': 'End combat', title: 'End combat', onClick: () => ui.endCombat?.() }),
  ];
}

export function MoreSheet({ ui }) {
  return buildMoreItems(ui, TOOL_GROUPS.NAVIGATION).map(itemRow);
}
