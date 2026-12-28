/**
 * NPC/monster-only subsections of the EntityForm: top-level
 * CR/size, monster-detail rows, and the dynamic Actions list. Each
 * component returns null when the active ruleset has no matching
 * metadata.
 */
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { rulesetHasAttackStats } from './system-fields.js';

export function NPCFields({ ui, entity, isPC, isEdit }) {
  const npc = ui.state.settings.systemConfig?.npc;
  if (!npc) return null;                 // ruleset has no NPC metadata concept
  const currentCr = isEdit && !isPC ? (entity?.cr ?? '') : '';
  const currentSize = isEdit && !isPC ? (entity?.size_category ?? '') : '';
  const shownSize = currentSize || npc.default_size;
  const crValues = npc.cr_values ?? [];
  const sizes = npc.size_categories ?? [];
  const showCr = npc.has_cr !== false;
  const showSize = sizes.length > 0;
  if (!showCr && !showSize) return null;
  return h('div', { class: 'entity-fields-npc', style: `display:${isPC ? 'none' : ''};` },
    h('div', { class: 'form-row' }, [
      showCr && h('div', { class: 'form-group' }, [
        h('label', { class: 'form-label', for: 'entity-cr' }, 'Challenge rating (CR)'),
        crValues.length
          ? h('select', { class: 'form-select', id: 'entity-cr' }, crValues.map(cr => h('option', { value: cr, selected: cr === currentCr }, cr)))
          : h('input', { type: 'text', class: 'form-input', id: 'entity-cr', value: currentCr }),
      ]),
      showSize && h('div', { class: 'form-group' }, [
        h('label', { class: 'form-label', for: 'entity-size' }, 'Size'),
        h('select', { class: 'form-select', id: 'entity-size' },
          sizes.map(s => h('option', { value: s, selected: s === shownSize }, s))),
      ]),
    ]));
}

export function NPCMonsterDetails({ ui, entity, isPC, isEdit }) {
  const npc = ui.state.settings.systemConfig?.npc;
  if (!npc) return null;
  const val = (k) => isEdit && !isPC ? (entity[k] || '') : '';
  const num = (k) => isEdit && !isPC ? (entity[k] ?? 0) : 0;
  const field = (id, label, opts = {}) => h('div', { class: 'form-group' }, [
    h('label', { class: 'form-label', for: id }, label),
    h('input', { type: opts.type || 'text', class: 'form-input', id, min: opts.min, value: opts.num ? num(opts.key) : val(opts.key) }),
  ]);
  const typeChoices = npc.creature_types ?? [];
  return h('div', { class: 'entity-fields-npc', style: `display:${isPC ? 'none' : ''};` }, [
    h('div', { class: 'form-row' }, [
      npc.has_alignment !== false && field('npc-alignment', 'Alignment', { key: 'alignment' }),
      typeChoices.length
        ? h('div', { class: 'form-group' }, [
            h('label', { class: 'form-label', for: 'npc-creature-type' }, 'Type'),
            h('select', { class: 'form-select', id: 'npc-creature-type' },
              [''].concat(typeChoices).map((t) =>
                h('option', { value: t, selected: t === val('creature_type') }, t || '(none)'))),
          ])
        : field('npc-creature-type', 'Type', { key: 'creature_type' }),
    ]),
    field('npc-senses', 'Senses', { key: 'senses' }),
    field('npc-languages', 'Languages', { key: 'languages' }),
    h('div', { class: 'form-row' }, [
      field('npc-damage-resistances', 'Resistances', { key: 'damage_resistances' }),
      field('npc-damage-immunities', 'Immunities', { key: 'damage_immunities' }),
    ]),
    h('div', { class: 'form-row' }, [
      field('npc-condition-immunities', 'Condition Immunities', { key: 'condition_immunities' }),
      field('npc-legendary-count', 'Legendary Actions', { type: 'number', key: 'legendary_actions_count', num: true, min: 0 }),
    ]),
  ]);
}

function ActionInput({ id, label, className, type = 'text', value }) {
  return h('div', { class: 'form-group' }, [
    h('label', { class: 'form-label', for: id }, label),
    h('input', { type, class: `form-input ${className}`, id, value }),
  ]);
}

function ActionFieldset({ action, index, onRemove, showCombatStats, attackDie }) {
  const id = (part) => `action-${action._k}-${part}`;
  return h('fieldset', { class: 'action-fieldset' }, [
    h('legend', { class: 'form-label action-fieldset__legend' }, [
      h('span', null, `Action ${index + 1}`),
      onRemove && h('button', {
        type: 'button',
        class: 'dbt dbt--sm dbt--ghost',
        'aria-label': `Remove action ${index + 1}: ${action.name || '(unnamed)'}`,
        onClick: onRemove,
      }, 'Remove'),
    ]),
    h(ActionInput, { id: id('name'), label: 'Name', className: 'action-name', value: action.name || '' }),
    h(ActionInput, { id: id('desc'), label: 'Description', className: 'action-desc', value: action.description || '' }),
    showCombatStats && h('div', { class: 'form-row' }, [
      attackDie && h(ActionInput, { id: id('attack-die'), label: attackDie.label, className: 'action-attack-die', type: 'number', value: action.attack_die ?? attackDie.default }),
      h(ActionInput, { id: id('attack'), label: 'Attack bonus', className: 'action-attack', type: 'number', value: action.attack_bonus || '' }),
      h(ActionInput, { id: id('damage'), label: 'Damage', className: 'action-damage', value: action.damage || '' }),
      h(ActionInput, { id: id('damage-type'), label: 'Damage type', className: 'action-damage-type', value: action.damage_type || '' }),
    ]),
  ]);
}

/**
 * Authoring list for `entity.actions[]`, used for both PCs and NPCs.
 * Each row is an `ActionFieldset` (name, description, and when
 * the ruleset uses combat attack stats: attack bonus, damage, damage
 * type) with a Remove button. The result is read at form-submit time
 * by `_parseActions(modal)` in entity/forms.js.
 */
export function NPCActions({ ui, entity, isEdit }) {
  const systemConfig = ui?.state?.settings?.systemConfig;
  const showCombatStats = rulesetHasAttackStats(systemConfig);
  const attackDie = systemConfig?.combat?.attack_die;
  const seed = (isEdit && Array.isArray(entity?.actions)) ? entity.actions : [{}];
  const [actions, setActions] = useState(seed.map((a, i) => ({ ...a, _k: i })));
  const removeAt = (i) => setActions((arr) => arr.filter((_, j) => j !== i));
  return h('div', null, [
    h('div', { id: 'entity-actions-list' }, actions.map((a, i) => h(ActionFieldset, {
      key: a._k, action: a, index: i, onRemove: () => removeAt(i), showCombatStats, attackDie,
    }))),
    h('button', {
      type: 'button', class: 'dbt', id: 'add-action-btn', style: 'width:100%;margin-bottom:var(--space-2xl);',
      onClick: () => setActions((as) => [...as, { _k: Date.now() }]),
    }, 'Add action'),
  ]);
}

export function HiddenFromPlayers({ entity, isEdit }) {
  return h('div', { class: 'form-group' },
    h('label', { class: 'form-check-row' }, [
      h('input', { type: 'checkbox', id: 'entity-hidden', checked: isEdit && entity.is_hidden }),
      'Hidden from players',
    ]));
}
