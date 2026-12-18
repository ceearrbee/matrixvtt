/** Press of a `tagged_list` row action, such as invoking an aspect. */
import { substituteTemplate, dispatchAnnounce } from './announce.js';
import { isDisabled } from './predicate.js';
import { memberDisplayName } from '../member-name.js';
import { esc } from '../../utils/domHelpers.js';
import { LOG_KINDS } from '../../utils/constants.js';

/**
 * Announces the entry, stages its bonus for the next roll and spends the
 * point. `note` ends the message. With no point left, none is taken.
 * With `newTotal` the bonus went to a roll already made, so nothing is
 * staged; `secret` keeps that total in the sender's own log.
 * @param {any} ui @param {any} character @param {any} action @param {string} entry
 * @param {{ note?: string, newTotal?: number, secret?: boolean }} [options]
 */
export function invokeEntry(ui, character, action, entry, options = {}) {
  const { note = '', newTotal, secret = false } = options;
  const message = substituteTemplate(action.announce ?? '', {
    actor: memberDisplayName(ui, ui?.widgetManager?.userId) ?? 'GM',
    value: entry,
    modifier: action.modifier ?? 0,
  });
  const line = (total) => [message, total, note].filter(Boolean).join(', ');
  const total = newTotal === undefined ? '' : `the new total is ${newTotal}`;
  // The sender's own message is not echoed into their log.
  ui?._log?.(LOG_KINDS.NOTE, esc(line(total)));
  // The resource update does not wait for the announcement to be sent.
  dispatchAnnounce(ui, line(secret ? '' : total));
  // A row_action without a `modifier` stages nothing for the next roll.
  if (newTotal === undefined && typeof action.modifier === 'number' && action.modifier !== 0) {
    const prior = Array.isArray(character.pending_modifiers) ? character.pending_modifiers : [];
    ui?.patchEntity?.(character.id, {
      pending_modifiers: [...prior, { value: action.modifier, source: entry }],
    });
  }
  if (action.decrement_field) {
    if (isDisabled(character, action.disable_when_lte)) return;
    const cur = Number(character[action.decrement_field] ?? 0);
    ui?.patchEntity?.(character.id, { [action.decrement_field]: cur - 1 });
  } else if (action.increment_field) {
    const cur = Number(character[action.increment_field] ?? 0);
    const amount = Number(action.amount ?? 1);
    ui?.patchEntity?.(character.id, { [action.increment_field]: cur + amount });
  }
}
