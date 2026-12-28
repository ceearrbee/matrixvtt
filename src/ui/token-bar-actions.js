/**
 * Pure action list for the contextual token bar. The bar shows the
 * selected token's most common actions; everything else stays in the
 * right-click menu. Kept DOM-free so tests exercise the permission
 * matrix directly.
 *
 * With more than one token selected the bar swaps to the actions that
 * mean something for a group. Sheet and Hide do not: one sheet cannot
 * show five characters, and a mixed visibility state has no single
 * answer.
 */

import { VTT_EVENTS } from '../utils/constants.js';
import { pendingPlacementSignal } from '../state/signals.js';

export function buildTokenBarActions({ isGM, isOwner, token, canMove = false, selectionSize = 1 }) {
  if (selectionSize > 1) return buildGroupActions({ isGM, count: selectionSize });
  const actions = [{
    id: 'sheet',
    label: 'Sheet',
    run: (ui) => {
      window.dispatchEvent(new CustomEvent(VTT_EVENTS.VIEW_SHEET, { detail: { tokenId: token.id } }));
      void ui;
    },
  }];
  if (canMove) {
    actions.push({ id: 'move', label: 'Move', run: () => { pendingPlacementSignal.value = { kind: 'move-token', tokenId: token.id, name: token.name }; } });
  }
  if (isGM || isOwner) {
    actions.push(
      { id: 'edit', label: 'Edit token', run: (ui) => ui.showTokenForm?.(token.id) },
      { id: 'damage', label: 'Damage', run: (ui) => ui.mapRenderer?.showDamageDialog?.(token.id, 'damage') },
      { id: 'heal', label: 'Heal', run: (ui) => ui.mapRenderer?.showDamageDialog?.(token.id, 'heal') },
      { id: 'condition', label: 'Condition', run: (ui) => ui.mapRenderer?.showConditionDialog?.(token.id) },
    );
  }
  if (isGM) {
    actions.push({
      id: 'hide',
      label: token.visible === false ? 'Show' : 'Hide',
      run: (ui) => ui.mapRenderer?.toggleTokenVisibility?.(token.id),
    });
  }
  return actions;
}

function buildGroupActions({ isGM, count }) {
  if (!isGM) return [];
  return [
    {
      id: 'damage',
      label: `Damage ${count}`,
      run: (ui) => ui.mapRenderer?.showGroupDamageDialog?.('damage'),
    },
    {
      id: 'heal',
      label: `Heal ${count}`,
      run: (ui) => ui.mapRenderer?.showGroupDamageDialog?.('heal'),
    },
    {
      id: 'condition',
      label: `Condition on ${count}`,
      run: (ui) => ui.mapRenderer?.showGroupConditionDialog?.(),
    },
  ];
}
