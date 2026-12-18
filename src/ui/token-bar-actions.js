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

import { actAs } from './act-as.js';
import { VTT_EVENTS } from '../utils/constants.js';

export function buildTokenBarActions({ isGM, isOwner, token, selectionSize = 1 }) {
  if (selectionSize > 1) return buildGroupActions({ isGM, count: selectionSize });
  const actions = [{
    id: 'sheet',
    label: 'Sheet',
    run: (ui) => {
      window.dispatchEvent(new CustomEvent(VTT_EVENTS.VIEW_SHEET, { detail: { tokenId: token.id } }));
      void ui;
    },
  }];
  if (isGM || isOwner) {
    actions.push(
      { id: 'edit', label: 'Edit token', run: (ui) => ui.showTokenForm?.(token.id) },
      { id: 'damage', label: 'Damage', run: (ui) => ui.mapRenderer?.showDamageDialog?.(token.id, 'damage') },
      { id: 'heal', label: 'Heal', run: (ui) => ui.mapRenderer?.showDamageDialog?.(token.id, 'heal') },
    );
  }
  if (isGM) {
    actions.push(
      { id: 'condition', label: 'Condition', run: (ui) => ui.mapRenderer?.showConditionDialog?.(token.id) },
      {
        id: 'hide',
        label: token.visible === false ? 'Show' : 'Hide',
        run: (ui) => ui.mapRenderer?.toggleTokenVisibility?.(token.id),
      },
      { id: 'act-as', label: 'Act as', run: (ui) => actAs(ui, token.id) },
      // The renderer's remove path asks for confirmation itself.
      { id: 'remove', label: 'Remove', danger: true, run: (ui) => ui.mapRenderer?.removeToken?.(token.id) },
    );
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
