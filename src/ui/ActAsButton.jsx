/**
 * The GM's Act as toggle in a sheet header. Absent for
 * players and for a sheet with no token to act through.
 */

import { h } from 'preact';
import { tokensSignal } from '../state/signals.js';
import { speakAsSignal } from '../state/ui-signals.js';
import { actAs, stopActingAs, isActingAs, tokenForSheet } from './act-as.js';
import { PersonIcon } from './icons/index.jsx';

export function ActAsButton({ ui, sheetId }) {
  tokensSignal.value;
  speakAsSignal.value;
  if (!ui.state.isGM()) return null;
  const token = tokenForSheet(ui.state, sheetId);
  if (!token) return null;
  const acting = isActingAs(token.id);
  const name = token.name || 'this token';
  return h('button', {
    type: 'button',
    class: `dbt dbt--sm${acting ? ' dbt--active' : ''}`,
    'aria-pressed': String(acting),
    'aria-label': `Act as ${name}`,
    title: acting
      ? `Acting as ${name}. Press to stop.`
      : `Select ${name}, open this sheet and speak as ${name}`,
    onClick: () => (acting ? stopActingAs(ui) : actAs(ui, token.id)),
  }, [h(PersonIcon, {}), acting ? ' Acting' : ' Act as']);
}
