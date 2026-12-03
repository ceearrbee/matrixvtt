/**
 * List-oriented section primitives - skill list, currency, inventory
 * summary and spell book. Turn-time actions live in `./actions.js`.
 * Dispatcher lives in `../characterSheetSections.js`.
 */

import { h, Fragment } from 'preact';
import { calcSkillBonus, proficiencyBonusFor } from '../skill-bonus.js';
import { computeCurrencyTotals } from '../../engine/currency.js';

/**
 * `skill_list` - reads `ruleset.skills[]` for the canonical list,
 * computes each bonus via `calcSkillBonus` (mirrors the Skills tab so
 * the same proficiency/expertise logic applies), renders one clickable
 * row per skill. Clicking rolls a skill check.
 */
export function SkillList({ ui, character, config }) {
  const ruleset = ui?.state?.settings?.systemConfig;
  const skills = Array.isArray(ruleset?.skills) ? ruleset.skills : [];
  if (skills.length === 0) {
    return h(Fragment, null, [
      h('div', { class: 'section-header' }, config?.label ?? 'Skills'),
      h('div', { class: 'narrative-list__empty' }, 'No skills declared by ruleset.'),
    ]);
  }
  const profBonus = proficiencyBonusFor(ruleset, character);
  const usesProficiency = ruleset?.formulas?.proficiency_bonus !== undefined;
  const attrLabels = {};
  (ruleset?.attributes || []).forEach((a) => { attrLabels[a.key] = a.label; });

  const rows = skills.map((sd) => {
    const bonus = calcSkillBonus(ui, character, sd, profBonus);
    const attrLabel = attrLabels[sd.attribute] || (sd.attribute || '').toUpperCase().slice(0, 3);
    const isProf = (character?.skill_proficiencies ?? []).includes(sd.key);
    const isExpert = (character?.skill_expertise ?? []).includes(sd.key);
    const dotState = isExpert ? 'expertise' : isProf ? 'proficient' : 'none';
    const signed = `${bonus >= 0 ? '+' : ''}${bonus}`;
    const name = attrLabel ? `${sd.label} (${attrLabel})` : sd.label;
    return h('div', {
      key: sd.key,
      class: 'narrative-list__row',
      role: 'button',
      tabindex: 0,
      'data-skill-key': sd.key,
      'aria-label': `${name}: ${signed}. Press Enter to roll.`,
      onClick: () => ui.rollSkillCheck?.(sd.label, bonus),
      onKeyDown: (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          ui.rollSkillCheck?.(sd.label, bonus);
        }
      },
    }, [
      usesProficiency && h('span', {
        class: `skill-full-row__prof-dot skill-full-row__prof-dot--${dotState}`,
        'aria-label': `Proficiency: ${dotState}`,
      }),
      h('span', { class: 'narrative-list__text' }, sd.label),
      h('span', { class: 'narrative-list__attr' }, attrLabel),
      h('span', { class: 'narrative-list__num' }, signed),
    ]);
  });
  return h('section', { class: 'narrative-section', 'aria-label': config?.label ?? 'Skills' }, [
    h('div', { class: 'section-header' }, config?.label ?? 'Skills'),
    h('div', { class: 'narrative-list' }, rows),
  ]);
}

/**
 * `currency` - one editable input per ruleset-declared denomination
 * (`ruleset.currency.denominations[]`).
 */
function formatCoin(value) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

export function Currency({ ui, character, config }) {
  const denoms = ui?.state?.settings?.systemConfig?.currency?.denominations;
  const list = Array.isArray(denoms) ? denoms : [];
  const canEdit = ui?.state?.canEditEntity?.(character) ?? true;
  const current = (character?.currency && typeof character.currency === 'object') ? character.currency : {};

  if (list.length === 0) {
    if (!canEdit) return null;
    return h(Fragment, null, [
      h('div', { class: 'section-header' }, config?.label ?? 'Currency'),
      h('div', { class: 'narrative-list__empty' }, 'No denominations declared by ruleset.'),
    ]);
  }

  const onBlur = (denom) => (e) => {
    const raw = e.target.value;
    const next = Number.isFinite(parseInt(raw, 10)) ? Math.max(0, parseInt(raw, 10)) : 0;
    const prior = Number(current[denom] ?? 0);
    if (next === prior) return;
    ui?.patchEntity?.(character.id, {
      currency: { ...current, [denom]: next },
    });
  };

  const totals = computeCurrencyTotals(current, { denominations: list });
  const base = list.find((d) => Number(d.value_in_base) === 1) ?? list[0];

  return h('section', {
    class: 'narrative-section',
    role: 'group',
    'aria-label': config?.label ?? 'Currency',
  }, [
    h('div', { class: 'section-header' }, config?.label ?? 'Currency'),
    totals && h('div', { class: 'currency-totals' }, [
      h('span', null, `${formatCoin(totals.totalValueInBase)} ${base?.key ?? ''}`.trim()),
      h('span', { class: 'currency-totals__weight' }, `${formatCoin(totals.totalWeight)} weight`),
    ]),
    h('div', { class: 'narrative-slots' }, list.map((d) => h('div', {
      key: d.key,
      class: 'narrative-slots__row',
    }, [
      h('label', {
        class: 'narrative-slots__label',
        for: `currency-${d.key}`,
      }, d.label),
      h('input', {
        type: 'number',
        id: `currency-${d.key}`,
        class: 'form-input narrative-slots__input',
        min: 0,
        step: 1,
        readOnly: !canEdit,
        defaultValue: String(Number(current[d.key] ?? 0)),
        onBlur: onBlur(d.key),
        'aria-label': d.label,
      }),
    ]))),
  ]);
}

/**
 * `inventory_summary` - one row per item; click to preview, "Use"
 * button for consumables, qty badge when > 1. Reads
 * `character.inventory_ids[]` against the `items` collection.
 */
export function InventorySummary({ ui, character, config }) {
  const ids = Array.isArray(character?.inventory_ids) ? character.inventory_ids : [];
  const items = ui?.state?.items;
  const rows = ids
    .map((id) => items?.get?.(id))
    .filter(Boolean);
  const label = config?.label ?? 'Inventory';
  const canEdit = ui?.state?.canEditEntity?.(character) ?? true;

  if (rows.length === 0) {
    // Read-only viewers don't need the "Inventory is empty." banner - it's
    // visual noise on a sheet that already has plenty to read.
    if (!canEdit) return null;
    return h('section', { class: 'narrative-section', 'aria-label': label }, [
      h('div', { class: 'section-header' }, label),
      h('div', { class: 'narrative-list__empty' }, 'Inventory is empty.'),
    ]);
  }

  return h('section', { class: 'narrative-section', 'aria-label': label }, [
    h('div', { class: 'section-header' }, label),
    h('ul', { class: 'narrative-list' }, rows.map((item) => {
      const qty = Number(item.quantity ?? 1);
      const isConsumable = item.consumable === true || item.kind === 'consumable';
      return h('li', { key: item.id, class: 'narrative-list__row', 'data-item-id': item.id }, [
        h('span', {
          class: 'narrative-list__text clickable',
          role: 'button',
          tabindex: 0,
          'aria-label': `Open ${item.name}`,
          onClick: () => ui?.showItemPreview?.(item.id),
          onKeyDown: (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              ui?.showItemPreview?.(item.id);
            }
          },
        }, item.name),
        qty > 1 && h('span', { class: 'narrative-list__qty' }, `× ${qty}`),
        isConsumable && h('button', {
          type: 'button',
          class: 'dbt dbt--sm',
          'aria-label': `Use ${item.name}`,
          title: `Use ${item.name}`,
          onClick: () => ui?.consumeItem?.(item.id),
        }, 'Use'),
      ]);
    })),
  ]);
}

/**
 * `spell_book` - known spells grouped by level. Each spell is clickable
 * to open the spell preview; level headers show used/total ratio when
 * slots are declared.
 */
export function SpellBook({ ui, character, config }) {
  const ids = Array.isArray(character?.spell_ids) ? character.spell_ids : [];
  const spells = ui?.state?.spells;
  const known = ids.map((id) => spells?.get?.(id)).filter(Boolean);
  const label = config?.label ?? 'Spellbook';
  const canEdit = ui?.state?.canEditEntity?.(character) ?? true;
  if (known.length === 0) {
    if (!canEdit) return null;
    return h('section', { class: 'narrative-section', 'aria-label': label }, [
      h('div', { class: 'section-header' }, label),
      h('div', { class: 'narrative-list__empty' }, 'No spells prepared.'),
    ]);
  }

  // Group by level (cantrips first as level 0).
  const byLevel = new Map();
  for (const s of known) {
    const lvl = Number(s.level ?? 0);
    if (!byLevel.has(lvl)) byLevel.set(lvl, []);
    byLevel.get(lvl).push(s);
  }
  const levels = Array.from(byLevel.keys()).sort((a, b) => a - b);
  const slots = (character?.spell_slots && typeof character.spell_slots === 'object') ? character.spell_slots : {};

  return h('section', { class: 'narrative-section', 'aria-label': label }, [
    h('div', { class: 'section-header' }, label),
    ...levels.map((lvl) => {
      const slot = slots[String(lvl)];
      const used = Number(slot?.used ?? 0);
      const total = Number(slot?.total ?? 0);
      const slotText = (lvl > 0 && total > 0) ? ` (${Math.max(0, total - used)}/${total})` : '';
      const levelHeader = lvl === 0 ? `Cantrips${slotText}` : `Level ${lvl}${slotText}`;
      return h('div', { key: `lvl-${lvl}`, class: 'narrative-group' }, [
        h('div', { class: 'section-header section-header--sub' }, levelHeader),
        h('ul', { class: 'narrative-list' }, byLevel.get(lvl).map((s) => h('li', {
          key: s.id, class: 'narrative-list__row',
        }, [
          h('span', {
            class: 'narrative-list__text clickable',
            role: 'button',
            tabindex: 0,
            'aria-label': `Open ${s.name}`,
            onClick: () => ui?.showSpellPreview?.(s.id),
            onKeyDown: (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                ui?.showSpellPreview?.(s.id);
              }
            },
          }, s.name),
        ]))),
      ]);
    }),
  ]);
}
