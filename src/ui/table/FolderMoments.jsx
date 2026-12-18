/** The folder's tabs for you: the selected token, your character, and your turn. Each reuses an existing control. */
import { h } from 'preact';
import { initiativeSignal } from '../../state/signals.js';
import { selectedTokenIdsSignal, selectedTokenSignal } from '../../state/ui-signals.js';
import { conditionLabel } from '../../state/rulesets.js';
import { buildTokenBarActions } from '../token-bar-actions.js';
import { TokenMoreButton } from '../TokenMoreButton.jsx';
import { FolderRow } from './FolderRow.jsx';
import { shortName } from './edge-folder.js';
import { harmOf, seatToken, turnBeads } from './seat.js';

const Note = ({ text }) => h('p', { class: 'edge-folder__note' }, text);

export function TokenSheet({ ui, isGM, token }) {
  const count = selectedTokenIdsSignal.value.size;
  const isOwner = token.owner_user_id != null && token.owner_user_id === ui.widgetManager?.userId;
  return [
    h(Note, { key: 'note', text: count > 1 ? `${count} tokens selected` : token.name || 'Token' }),
    ...buildTokenBarActions({ isGM, isOwner, token, selectionSize: count }).map((a) => h(FolderRow, {
      key: a.id, label: a.label, danger: a.danger, 'data-bar-action': a.id, onClick: () => a.run(ui),
    })),
    count <= 1 && h(TokenMoreButton, { key: 'more', ui, token }),
  ];
}

export function MeSheet({ ui, entity }) {
  const ruleset = ui.state.settings?.systemConfig;
  const harm = harmOf(ruleset, entity);
  const token = seatToken(ui.state, entity);
  const onMap = ui.mapRenderer && token?.map_id === ui.state.map?.id;
  const check = ruleset?.dice?.check ?? '1d20';
  const conditions = (token?.conditions ?? []).map((c) => conditionLabel(ruleset, c));
  return [
    h(Note, { key: 'note', text: harm ? `${entity.name}, ${harm.label} ${harm.value} of ${harm.max}` : entity.name }),
    h(FolderRow, { key: 'check', label: 'Roll a check', title: `Roll ${check}`, onClick: () => ui.rollDice(check) }),
    onMap && h(FolderRow, {
      key: 'conditions', label: conditions.length ? `Conditions: ${conditions.join(', ')}` : 'Conditions',
      onClick: () => ui.mapRenderer.showConditionDialog(token.id),
    }),
    h(FolderRow, { key: 'sheet', label: 'Open my sheet', onClick: () => ui.selectCharacterById(entity.id) }),
  ];
}

// Beads are the actions of the turn. Their names differ from the turn marker's so that no two buttons read alike.
export function TurnSheet({ ui }) {
  const beads = turnBeads(ui.state, initiativeSignal.value, true);
  const foe = ui.state.tokens.get(selectedTokenSignal.value);
  const canAttack = foe && foe.owner_user_id !== ui.widgetManager?.userId;
  return [
    h(FolderRow, { key: 'end', label: 'End my turn', onClick: () => ui.nextTurn() }),
    ...beads.map(({ key, title, spent }) => h(FolderRow, {
      key, label: title, 'aria-label': `${title} this turn`, 'aria-pressed': String(spent), onClick: () => ui.toggleCombatAction(key),
    })),
    canAttack && h(FolderRow, { key: 'attack', label: `Attack ${shortName(foe.name)}`, onClick: () => ui._showAttackFromTargetModal(foe.id) }),
  ];
}
