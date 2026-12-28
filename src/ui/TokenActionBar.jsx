/**
 * Contextual actions for the selected token,
 * docked at the top of the map region (tldraw pattern). Renders only
 * while a token is selected; every action also exists in the token's
 * right-click menu or the sheet, so the bar is an accelerator, not
 * the only path.
 */

import { h } from 'preact';
import {
  selectedTokenSignal,
  selectedTokenIdsSignal,
  companionCollapsedSignal,
  fullSheetOpenSignal,
  activeTabSignal,
  selectedEntitySignal,
  selectedCharacterIdSignal,
  selectedNPCIdSignal,
} from '../state/ui-signals.js';
import { tokensSignal, initiativeSignal } from '../state/signals.js';
import { buildTokenBarActions } from './token-bar-actions.js';
import { TokenMoreButton } from './TokenMoreButton.jsx';
import { tableLookOn } from './look.js';
import { TABS } from '../utils/constants.js';

export function TokenActionBar({ ui }) {
  // In a fight only the token with the turn may move.
  initiativeSignal.value;
  const selectedId = selectedTokenSignal.value;
  const token = selectedId ? tokensSignal.value?.get?.(selectedId) : null;
  if (!token) return null;

  const selectionSize = selectedTokenIdsSignal.value.size;

  // The bar gives way while this token's own sheet is open: a floating one in Table, the companion in Classic.
  const isSheetOpen = tableLookOn() ? fullSheetOpenSignal.value : !companionCollapsedSignal.value;
  const tab = activeTabSignal.value;
  const isInspectingTab = tab === TABS.NPC || tab === TABS.SHEET || tab === TABS.SPELLS || tab === TABS.SKILLS || tab === TABS.ITEMS;
  const inspectingEntityId = selectedEntitySignal?.value
    ?? (tab === TABS.SHEET ? selectedCharacterIdSignal.value : selectedNPCIdSignal.value);
  const tokenEntityId = token.sheet_id || token.character_id || token.npc_id || token.id;
  const matchesEntity = inspectingEntityId && (
    inspectingEntityId === tokenEntityId ||
    inspectingEntityId === token.id ||
    (token.sheet_id && inspectingEntityId === token.sheet_id) ||
    (token.character_id && inspectingEntityId === token.character_id) ||
    (token.npc_id && inspectingEntityId === token.npc_id)
  );

  if (selectionSize <= 1 && isSheetOpen && isInspectingTab && matchesEntity) {
    return null;
  }

  const isGM = ui.state?.isGM?.() === true;
  const isOwner = token.owner_user_id != null
    && token.owner_user_id === ui.widgetManager?.userId;
  const actions = buildTokenBarActions({ isGM, isOwner, token, canMove: ui.state?.canMoveToken?.(token.id) === true, selectionSize });
  if (actions.length === 0) return null;

  const label = selectionSize > 1
    ? `Actions for ${selectionSize} selected tokens`
    : `Actions for ${token.name || 'token'}`;
  const name = selectionSize > 1 ? `${selectionSize} selected` : (token.name || 'Token');

  return h('div', { id: 'token-action-bar', class: 'token-action-bar', role: 'toolbar', 'aria-label': label }, [
    h('span', { class: 'token-action-bar__name' }, name),
    ...actions.map((a) => h('button', {
      key: a.id,
      type: 'button',
      class: 'dbt dbt--sm',
      'data-bar-action': a.id,
      onClick: () => a.run(ui),
    }, a.label)),
    selectionSize <= 1 && h(TokenMoreButton, { ui, token }),
  ]);
}
