/**
 * ClocksPanel - the GM's countdowns: add, tick, rename, show to players, delete.
 * Rendered inside the GM sidebar tab.
 */
import { h } from 'preact';
import { clocksSignal } from '../../../state/signals.js';
import { FormReader } from '../../../utils/forms.js';
import { allocateEntityId } from '../../../utils/stable-id.js';
import { showErrorNotification } from '../../../utils/errorHandling.js';
import { LIBRARY_KIND } from '../../../utils/constants.js';
import { TrashIcon } from '../../icons/index.jsx';
import { SaveToLibraryButton } from '../../library/SaveToLibraryButton.jsx';
import { ClockFace } from '../../clocks/ClockFace.jsx';
import { tickClockAndLog } from '../../clocks/clock-actions.js';

const SEGMENT_CHOICES = Array.from({ length: 11 }, (_, i) => i + 2);

async function addClock(ui, e) {
  e.preventDefault();
  const form = e.currentTarget;
  const reader = new FormReader(form);
  const name = reader.getField('clock-name-input').trim();
  if (!name) return;
  try {
    const id = await allocateEntityId('clock', ui.state.clocks);
    await ui.state.addClock({ id, name, segments: reader.getInt('clock-segments-input'), filled: 0, gm_only: true });
    form.reset();
  } catch (err) {
    showErrorNotification(err);
  }
}

function ClockRow({ ui, clock }) {
  const write = (patch) => ui.state.updateClock(clock.id, patch).catch(showErrorNotification);
  return h('li', {
    class: 'clock-row', 'data-clock': clock.id,
    style: 'display:flex;align-items:center;gap:var(--space-sm);margin-bottom:var(--space-md);',
  }, [
    h(ClockFace, { clock, key: 'face' }),
    h('div', { style: 'flex:1;min-width:0;', key: 'main' }, [
      h('input', {
        type: 'text', class: 'form-input', defaultValue: clock.name, 'aria-label': `Name of clock ${clock.name}`,
        onChange: (e) => { const name = e.currentTarget.value.trim(); if (name) write({ name }); },
      }),
      h('label', { class: 'form-check-row muted-small' }, [
        h('input', {
          type: 'checkbox', checked: !clock.gm_only, 'aria-label': `Show ${clock.name} to players`,
          onChange: (e) => write({ gm_only: !e.currentTarget.checked }),
        }),
        'Show to players',
      ]),
    ]),
    h('button', {
      type: 'button', class: 'dbt dbt--compact', 'aria-label': `Empty one segment of ${clock.name}`,
      title: 'Empty one segment', onClick: () => tickClockAndLog(ui, clock.id, -1),
    }, '-'),
    h('button', {
      type: 'button', class: 'dbt dbt--compact', 'aria-label': `Fill one segment of ${clock.name}`,
      title: 'Fill one segment', onClick: () => tickClockAndLog(ui, clock.id, 1),
    }, '+'),
    h(SaveToLibraryButton, { ui, kind: LIBRARY_KIND.CLOCK, entity: clock }),
    h('button', {
      type: 'button', class: 'dbt dbt--compact', style: 'color:var(--color-text-danger)',
      'aria-label': `Delete clock ${clock.name}`, title: 'Delete clock',
      onClick: () => ui.state.removeClock(clock.id).catch(showErrorNotification),
    }, h(TrashIcon, {})),
  ]);
}

/** @param {{ ui: any }} props */
export function ClocksPanel({ ui }) {
  clocksSignal.value;
  const clocks = [...ui.state.clocks.values()];
  return h('div', { class: 'gm-panel gm-panel--clocks', style: 'padding:var(--space-xl);' }, [
    h('form', {
      'data-clock-add': true, onSubmit: (e) => addClock(ui, e), noValidate: true,
      style: 'display:flex;gap:var(--space-sm);margin-bottom:var(--space-lg);', key: 'add',
    }, [
      h('input', {
        type: 'text', id: 'clock-name-input', name: 'name', class: 'form-input', style: 'flex:1;min-width:0;',
        placeholder: 'Clock name', 'aria-label': 'Clock name', autocomplete: 'off',
      }),
      h('select', {
        id: 'clock-segments-input', name: 'segments', class: 'form-input', style: 'width:auto;', 'aria-label': 'Segments', defaultValue: '6',
      }, SEGMENT_CHOICES.map((n) => h('option', { key: n, value: String(n) }, `${n} segments`))),
      h('button', { type: 'submit', class: 'dbt dbt--sm btn-primary' }, 'Add clock'),
    ]),
    clocks.length === 0
      ? h('div', { class: 'muted-small', style: 'text-align:center;margin-top:var(--space-3xl);', key: 'none' }, 'No clocks yet')
      : h('ul', { style: 'list-style:none;margin:0;padding:0;', key: 'list' },
        clocks.map((clock) => h(ClockRow, { key: `${clock.id}:${clock.name}`, ui, clock }))),
  ]);
}
