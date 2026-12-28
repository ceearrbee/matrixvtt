/**
 * Track narrative primitives: slot lists, box tracks and resource pools.
 * Action primitives live in `./narrative.js`; the dispatcher in
 * `../characterSheetSections.js`.
 */

import { h } from 'preact';

/**
 * `slot_list` - N labeled editable single-line slots. Each slot holds
 * a string at `character[field][key]`. Generic; rulesets configure
 * the slots array.
 *
 *   { kind: 'slot_list', field, label, slots: [{ key, label }, …] }
 */
export function SlotList({ ui, character, config }) {
  const field = config?.field;
  const slots = Array.isArray(config?.slots) ? config.slots : [];
  const current = (character?.[field] && typeof character[field] === 'object') ? character[field] : {};

  const onBlur = (key) => (e) => {
    const next = e.target.value;
    if (next === (current[key] ?? '')) return;
    const patch = { [field]: { ...current, [key]: next } };
    ui?.patchEntity?.(character.id, patch);
  };

  const sectionLabel = config?.label ?? '';
  const headerId = `slot-list-${field}-h`;

  return h('section', { class: 'narrative-section', 'aria-labelledby': headerId }, [
    h('div', { class: 'section-header', id: headerId }, sectionLabel),
    h('div', { class: 'narrative-slots', role: 'group', 'aria-labelledby': headerId },
      slots.map((slot) => {
        const value = current[slot.key] ?? '';
        return h('div', { key: slot.key, class: 'narrative-slots__row' }, [
          h('label', {
            class: 'narrative-slots__label',
            for: `slot-${field}-${slot.key}`,
          }, slot.label),
          h('input', {
            type: 'text',
            id: `slot-${field}-${slot.key}`,
            class: `form-input narrative-slots__input${value ? '' : ' is-empty'}`,
            placeholder: slot.label,
            defaultValue: value,
            onBlur: onBlur(slot.key),
            autocomplete: 'off',
          }),
        ]);
      })),
  ]);
}

/**
 * `box_track` - generalized stress-track primitive. Supports multiple
 * named tracks via `config.tracks`; back-compat falls back to a single
 * track driven by `systemConfig.harm_model.boxes` (legacy `stress_boxes`).
 *
 *   { kind: 'box_track', field, label,
 *     tracks?: [{ name, capacities: [1,2,3] }, …] }
 *
 * Multi-track shape: character[field] = { Physical: [bool,…], … }
 * Legacy shape:      character[field] = [bool, …]
 */
export function BoxTrack({ ui, character, config }) {
  const field = config?.field ?? 'stress';
  const label = config?.label ?? 'Stress';
  const multi = Array.isArray(config?.tracks) && config.tracks.length > 0;

  if (multi) {
    const tracksValue = (character?.[field] && typeof character[field] === 'object' && !Array.isArray(character[field]))
      ? character[field] : {};
    const toggle = (trackName, idx, capacity) => () => {
      const current = Array.isArray(tracksValue[trackName])
        ? tracksValue[trackName].slice()
        : Array.from({ length: capacity }, () => false);
      while (current.length < capacity) current.push(false);
      current[idx] = !current[idx];
      ui?.patchEntity?.(character.id, { [field]: { ...tracksValue, [trackName]: current } });
    };
    return h('section', { class: 'narrative-section' }, [
      h('div', { class: 'section-header' }, label),
      h('div', { role: 'group', 'aria-label': label },
        config.tracks.map((t) => {
          const caps = Array.isArray(t.capacities) ? t.capacities : [];
          const arr = Array.isArray(tracksValue[t.name]) ? tracksValue[t.name] : [];
          return h('fieldset', { key: t.name, class: 'narrative-track' }, [
            h('legend', null, t.name),
            h('div', { class: 'narrative-track__boxes' },
              caps.map((cap, i) => h('label', {
                key: i,
                class: 'narrative-track__box',
                title: `${t.name} ${cap}`,
              }, [
                h('input', {
                  type: 'checkbox',
                  checked: arr[i] === true,
                  onChange: toggle(t.name, i, caps.length),
                  'aria-label': `${t.name} ${cap}${arr[i] ? ' (checked)' : ''}`,
                }),
                h('span', null, cap),
              ]))),
          ]);
        })),
    ]);
  }

  // Legacy single-track path. Read capacities from ruleset; values from
  // a flat array on the character.
  const boxes = ui?.state?.settings?.systemConfig?.harm_model?.boxes ?? [];
  const checked = Array.isArray(character?.[field]) ? character[field] : boxes.map(() => false);
  const toggle = (i) => () => {
    const next = boxes.map((_, j) => (j === i ? !checked[j] : (checked[j] === true)));
    ui?.patchEntity?.(character.id, { [field]: next });
  };
  return h('section', { class: 'narrative-section' }, [
    h('div', { class: 'section-header' }, label),
    h('fieldset', { class: 'narrative-track' }, [
      h('legend', { class: 'sr-only' }, label),
      h('div', { class: 'narrative-track__boxes' },
        boxes.map((cap, i) => h('label', {
          key: i,
          class: 'narrative-track__box',
          title: `${label} ${cap}`,
        }, [
          h('input', {
            type: 'checkbox',
            checked: checked[i] === true,
            onChange: toggle(i),
            'aria-label': `${label} ${cap}${checked[i] ? ' (checked)' : ''}`,
          }),
          h('span', null, cap),
        ]))),
    ]),
  ]);
}

/**
 * `resource_pool` - discrete spend/refill integer pool. Sister to
 * `resource_track` (HP-bar variant); this one is a number with +/−
 * and optional Refresh-to-N buttons.
 *
 *   { kind: 'resource_pool', field, label,
 *     min?, max_field?, refresh_field?, refresh?: number,
 *     reroll?: { label, note } }   (see narrative/reroll.js)
 */
export function ResourcePool({ ui, character, config }) {
  const field = config?.field;
  const label = config?.label ?? '';
  const cur = Number(character?.[field] ?? 0);
  const min = Number(config?.min ?? 0);
  const max = config?.max_field != null ? Number(character?.[config.max_field] ?? Infinity) : Infinity;
  const refreshTo = config?.refresh ?? (config?.refresh_field != null ? character?.[config.refresh_field] : undefined);

  const set = (next) => ui?.patchEntity?.(character.id, { [field]: next });
  const dec = () => { if (cur > min) set(cur - 1); };
  const inc = () => { if (cur < max) set(cur + 1); };
  const refresh = () => {
    const n = Number(refreshTo);
    if (Number.isFinite(n)) set(n);
  };

  const valueLabel = max !== Infinity ? `${cur} / ${max}` : String(cur);
  return h('div', {
    class: 'narrative-pool',
    role: 'group',
    'aria-label': `${label} (${valueLabel})`,
  }, [
    h('span', { class: 'narrative-pool__label' }, label),
    h('span', {
      class: 'narrative-pool__value',
      'aria-live': 'polite',
      'aria-atomic': 'true',
    }, [h('span', { class: 'sr-only' }, `${label} `), valueLabel]),
    h('button', {
      type: 'button', class: 'dbt dbt--compact',
      'aria-label': `Decrease ${label}`,
      title: `Decrease ${label}`,
      onClick: dec, disabled: cur <= min,
    }, '−'),
    h('button', {
      type: 'button', class: 'dbt dbt--compact',
      'aria-label': `Increase ${label}`,
      title: `Increase ${label}`,
      onClick: inc, disabled: cur >= max,
    }, '+'),
    refreshTo != null && h('button', {
      type: 'button', class: 'dbt dbt--sm',
      'aria-label': `Refresh ${label} to ${refreshTo}`,
      title: `Reset ${label} to ${refreshTo}`,
      onClick: refresh,
      disabled: cur === Number(refreshTo),
    }, `Refresh → ${refreshTo}`),
  ]);
}
