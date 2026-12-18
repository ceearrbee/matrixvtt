/**
 * The damage and condition dialogs on the form kit. They only collect
 * input; combat.js passes in the callbacks that write the tokens.
 */

import { h } from 'preact';
import { useState, useRef } from 'preact/hooks';
import * as v from 'valibot';
import { FormFooter } from '../../ui/form-kit/FormFooter.jsx';
import { Field } from '../../ui/form-kit/Field.jsx';
import { useFormSubmit } from '../../ui/form-kit/useFormSubmit.js';
import { intRange } from '../../utils/form-schemas.js';
import { getConditions, conditionLabel } from '../../state/rulesets.js';

const DAMAGE_FIELDS = Object.freeze({ amount: { id: 'dmg-amount', type: 'int' } });
const damageSchema = () => v.object({ amount: intRange('Amount', 1, undefined, { required: true }) });

export function DamageDialog({ count, isHeal, onApply, onClose }) {
  const formRef = useRef(null);
  const { onSubmit, busy } = useFormSubmit({
    formRef, fields: DAMAGE_FIELDS, schema: damageSchema(), onClose,
    save: ({ amount }) => onApply(amount),
    action: isHeal ? 'apply healing' : 'apply damage',
  });
  return h('form', { ref: formRef, onSubmit, noValidate: true }, [
    h(Field, {
      id: 'dmg-amount', label: 'Amount', required: true,
      help: count > 1 ? `Applies to each of the ${count} selected tokens.` : '',
    }, (attrs) => h('input', { type: 'number', ...attrs, defaultValue: 0, min: 1 })),
    h(FormFooter, {
      submitLabel: isHeal ? 'Apply healing' : 'Apply damage', submitId: 'dmg-apply-btn', onCancel: onClose, busy,
    }),
  ]);
}

function initialDurations(token) {
  const out = {};
  for (const [cond, d] of Object.entries(token.condition_durations || {})) {
    if (d?.duration_rounds) out[cond] = String(d.duration_rounds);
  }
  return out;
}

/** Keeps a positive round count per ticked condition; blank means none. */
function durationsToSave(selected, durations) {
  const out = {};
  for (const cond of selected) {
    const rounds = parseInt(durations[cond] ?? '', 10);
    if (Number.isFinite(rounds) && rounds > 0) out[cond] = { duration_rounds: rounds };
  }
  return out;
}

/** The level of each condition that has one: as on the token while it is in effect, otherwise 1. */
function initialLevels(leveled, token) {
  return Object.fromEntries(leveled.map(({ key, level_field }) => [
    key, String((token.conditions?.includes(key) && token[level_field]) || 1),
  ]));
}

/** Token fields for the levels: 1 to `max_level` while ticked, 0 otherwise. */
function levelsToSave(leveled, selected, levels) {
  return Object.fromEntries(leveled.map(({ key, level_field, max_level }) => [
    level_field,
    selected.has(key) ? Math.min(max_level ?? Infinity, Math.max(1, parseInt(levels[key], 10) || 1)) : 0,
  ]));
}

/**
 * A filterable list of conditions. A row's rounds field appears only
 * while that row is ticked, the only time it can be used.
 */
export function ConditionDialog({ systemConfig, token, onSave, onClose }) {
  const [selected, setSelected] = useState(() => new Set(token.conditions || []));
  const [durations, setDurations] = useState(() => initialDurations(token));
  const leveled = getConditions(systemConfig).filter((c) => c.level_field);
  const [levels, setLevels] = useState(() => initialLevels(leveled, token));
  const [filter, setFilter] = useState('');

  // The system's own vocabulary, plus anything already on the token
  // that the system does not declare (a hand-typed or imported one).
  const declared = getConditions(systemConfig).map((c) => c.key);
  const all = [...declared, ...[...selected].filter((c) => !declared.includes(c))];

  // A condition in effect stays listed whatever the filter says.
  const needle = filter.trim().toLowerCase();
  const shown = all.filter((c) => !needle
    || c.toLowerCase().includes(needle)
    || conditionLabel(systemConfig, c).toLowerCase().includes(needle)
    || selected.has(c));

  // With no declared conditions, or a name this system lacks, the
  // filter doubles as the way to add one.
  const typed = filter.trim();
  const canAddTyped = typed !== '' && !all.some(
    (c) => c.toLowerCase() === typed.toLowerCase()
      || conditionLabel(systemConfig, c).toLowerCase() === typed.toLowerCase(),
  );
  const addTyped = () => {
    setSelected(new Set([...selected, typed.toLowerCase()]));
    setFilter('');
  };

  const toggle = (cond) => (e) => {
    const next = new Set(selected);
    if (e.currentTarget.checked) next.add(cond);
    else next.delete(cond);
    setSelected(next);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    onClose();
    await onSave([...selected], durationsToSave(selected, durations), levelsToSave(leveled, selected, levels));
  };

  return h('form', { onSubmit, noValidate: true }, [
    h('p', { class: 'form-help', style: 'margin-top:0;' }, 'Tick a condition to apply it.'),
    h('div', { 'data-snapshot-skip': true }, [
      h('label', { class: 'sr-only', for: 'cond-filter' }, 'Filter conditions'),
      h('input', {
        type: 'search', id: 'cond-filter', class: 'form-input',
        placeholder: 'Filter conditions…', autocomplete: 'off',
        value: filter,
        onInput: (e) => setFilter(e.currentTarget.value),
        onKeyDown: (e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          if (canAddTyped) addTyped();
        },
      }),
    ]),
    h('div', { class: 'cond-list', role: 'group', 'aria-label': 'Conditions and durations' },
      shown.map((c) => h('div', { class: 'cond-list__row', key: c }, [
        h('label', { class: 'cond-grid__label', for: `cond-chk-${c}` }, [
          h('input', {
            type: 'checkbox', id: `cond-chk-${c}`, class: 'cond-check', value: c,
            checked: selected.has(c), onChange: toggle(c),
          }),
          h('span', null, conditionLabel(systemConfig, c)),
        ]),
        selected.has(c) && c in levels && h('label', { class: 'cond-list__level' }, [
          'Level ',
          h('input', {
            type: 'number', class: 'form-input cond-grid__duration',
            min: 1, max: leveled.find((l) => l.key === c).max_level, step: 1, value: levels[c],
            'aria-label': `${conditionLabel(systemConfig, c)} level`,
            onInput: (e) => setLevels({ ...levels, [c]: e.currentTarget.value }),
          }),
        ]),
        selected.has(c) && h('input', {
          type: 'number', id: `cond-dur-${c}`, class: 'cond-duration form-input cond-grid__duration',
          'data-condition': c, min: '0', step: '1', placeholder: 'rounds',
          value: durations[c] ?? '',
          'aria-label': `${conditionLabel(systemConfig, c)} rounds until expiry`,
          'aria-describedby': 'cond-dur-help',
          onInput: (e) => setDurations({ ...durations, [c]: e.currentTarget.value }),
        }),
      ]))),
    selected.size > 0 && h('p', { id: 'cond-dur-help', class: 'form-hint' },
      'Rounds counts down each round. Blank means it never expires; clear it by hand.'),
    canAddTyped && h('button', {
      type: 'button', class: 'dbt', onClick: addTyped,
    }, `Add "${typed}"`),
    shown.length === 0 && !canAddTyped && h('p', { class: 'form-help' },
      declared.length === 0
        ? 'This game system declares no conditions. Type one above to add it.'
        : `No condition matches "${filter}".`),
    h(FormFooter, { submitLabel: 'Save conditions', submitId: 'cond-apply-btn', onCancel: onClose }),
  ]);
}
