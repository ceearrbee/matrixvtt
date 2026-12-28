/**
 * Display-only section primitives for the character/NPC sheet: simple
 * readouts and basic editable fields. The interactive narrative
 * primitives live in `./narrative.js` and `./tracks.js`; the larger
 * list/action surfaces in `./lists.js`; the dispatcher in
 * `../characterSheetSections.js`.
 */

import { h, Fragment } from 'preact';
import { getHPColor } from '../../utils/format.js';
import { renderMarkdown } from '../../utils/renderMarkdown.js';
import { computeDerived } from '../../engine/computeDerived.js';
import { buildCharacterFormulaContext } from '../../engine/characterFormulaContext.js';
import { conditionLabel, defenceLabel } from '../../state/rulesets.js';
import { tokensSignal } from '../../state/signals.js';
import { tokenForSheet } from '../act-as.js';
import { tableLookOn } from '../look.js';
import { EmptyState } from '../EmptyState.jsx';
import { ENTITY_TYPES } from '../../utils/constants.js';
import { DynamicAttributes } from '../DynamicAttributes.jsx';
import { ResourcePool } from './tracks.js';
import { getPrivateNote, setPrivateNote } from '../../utils/private-notes.js';

function resolveInventory(character, itemsMap) {
  const ids = character?.inventory_ids ?? [];
  const out = [];
  for (const id of ids) {
    const item = itemsMap?.get?.(id);
    if (item) out.push(item);
  }
  return out;
}

export function resolveStatValue(ui, character, stat) {
  if (stat.formula) {
    const ruleset = ui.state.settings.systemConfig;
    // Rich ctx - attribute mods, derived.pb, cast.mod, proficient.<skill>
    // - so ruleset-level formulas like `passive_perception` or
    // `spell_save_dc` resolve without the stat_grid renderer caring how.
    const ctx = buildCharacterFormulaContext(ruleset, character, {
      inventory: resolveInventory(character, ui.state.items),
    });
    const v = computeDerived(ruleset, stat.formula, ctx);
    if (v !== null && v !== undefined) return v;
  }
  if (stat.field) {
    const v = character[stat.field];
    if (v !== null && v !== undefined) return v;
  }
  return '-';
}

/**
 * Notes sink - feeds rendered-markdown HTML for character notes. The
 * sole producer is `renderMarkdown(character.notes)`, which sanitises
 * to a known-safe HTML subset; no other caller is allowed.
 */
function TrustedMarkup({ html, class: cls }) {
  return h('div', {
    class: cls,
    // eslint-disable-next-line vtt/no-raw-html-interpolation -- sole producer is renderMarkdown(character.notes)
    dangerouslySetInnerHTML: { __html: html },
  });
}

export function ResourceTrack({ ui, character, config }) {
  const field = config.current_field ?? 'hp_current';
  const cur = character[field] ?? 0;
  const max = character[config.max_field ?? 'hp_max'] ?? 0;
  const canEdit = ui.state.canEditEntity(character);
  const pct = max > 0 ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0;
  const label = config.label ?? 'HP';
  const id = config.id ?? 'hp';
  const kind = character.type === ENTITY_TYPES.NPC ? 'npc' : 'character';
  // HP has its own write path (sync to tokens and initiative); any other track patches its own field.
  const isHp = field === 'hp_current';
  const clamped = (n) => Math.max(0, max > 0 ? Math.min(max, n) : n);
  const patchTrack = (n) => ui.patchEntity?.(character.id, { [field]: clamped(n) });
  const adjust = (delta) => (isHp ? ui.adjustHP?.(character.id, delta, kind) : patchTrack(cur + delta));
  const onBlur = (e) => {
    const n = parseInt(e.target.value, 10);
    const next = Number.isNaN(n) ? cur : clamped(n);
    // The box is not remounted when the stored value stays put, so it shows that value itself.
    e.target.value = String(next);
    if (next === cur) return;
    if (isHp) ui.setHP?.(character.id, e.target.value, kind);
    else patchTrack(next);
  };
  const adjustBtn = (delta, text) => h('button', {
    class: 'dbt dbt--compact',
    'aria-label': `${delta > 0 ? 'Increase' : 'Reduce'} ${label} by 1`,
    title: `${delta > 0 ? '+' : ''}${delta} ${label}`,
    onClick: () => adjust(delta),
  }, text);
  return h('div', { class: 'hp-bar', title: `${label}: ${cur} / ${max}` }, [
    h('div', { class: 'hp-bar__header' }, [
      h('span', { class: 'hp-bar__label' }, label),
      canEdit
        ? h(Fragment, null, [
            h('input', {
              type: 'number', class: 'hp-edit-input',
              key: `${id}-${character.id}-${cur}`,
              defaultValue: cur, min: 0, max,
              'aria-label': `Current ${label}`,
              onBlur,
              onKeyDown: (e) => { if (e.key === 'Enter') e.target.blur(); },
            }),
            ` / ${max}`,
            h('div', { class: 'row-xs push-right' }, [
              adjustBtn(-1, '−'), adjustBtn(1, '+'),
            ]),
          ])
        : h('span', { class: 'hp-bar__value' }, `${cur} / ${max}`),
    ]),
    h('div', {
      class: 'hp-bar__track', role: 'meter', 'aria-label': label,
      'aria-valuenow': cur, 'aria-valuemin': 0, 'aria-valuemax': max,
    },
      h('div', { class: 'hp-bar__fill', style: `width: ${pct}%; background: ${getHPColor(pct)};` })),
  ]);
}

export function StatGrid({ ui, character, config }) {
  // What a ruleset marks for the Spells tab is drawn there.
  const stats = (config.stats ?? []).filter((s) => (s.tab ?? null) === (config.tab ?? null));
  const defence = defenceLabel(ui.state.settings.systemConfig);
  const grid = h('div', { class: 'stats-grid stats-grid--3col' },
    stats.map((s, i) => h('div', { key: i, class: 'ab', title: s.label, 'data-defence': s.label === defence ? '' : undefined }, [
      h('div', { class: 'ab__label' }, s.label),
      h('div', { class: 'ab__value' }, resolveStatValue(ui, character, s)),
    ])),
  );
  if (!config.label) return grid;
  if (config.label === 'Load and Wealth' || config.collapsed) {
    return h('details', { class: 'sheet-section-collapsible' }, [
      h('summary', { class: 'section-header' }, config.label),
      grid,
    ]);
  }
  return h(Fragment, null, [
    h('div', { class: 'section-header' }, config.label),
    grid,
  ]);
}

export function Attributes({ ui, character }) {
  return h(Fragment, null, [
    h('div', { class: 'section-header' }, 'Attributes'),
    h(DynamicAttributes, { ui, attributes: character.attributes || {}, character }),
  ]);
}

export function Saves({ ui, character }) {
  const saves = ui._deriveCharacterSaves?.(character);
  if (!saves || !Object.keys(saves).length) {
    return h(Fragment, null, [
      h('div', { class: 'section-header' }, 'Saving Throws'),
      h('div', { class: 'entity-subtitle entity-subtitle--none' },
        'None defined for this character.'),
    ]);
  }
  return h(Fragment, null, [
    h('div', { class: 'section-header' }, 'Saving Throws'),
    h('div', {
      class: 'save-grid',
    }, Object.entries(saves).map(([label, bonus]) => h('div', {
        key: label,
        class: 'skill-row skill-row--roll',
        title: `Roll ${label} saving throw`,
        onClick: () => ui.rollSkillCheck?.(label, bonus),
      }, [
        h('span', { class: 'skill-row__name' }, label),
        h('span', { class: 'skill-row__bonus' }, `${bonus >= 0 ? '+' : ''}${bonus}`),
      ]))),
  ]);
}

/** The dialog writes conditions to the token, so a sheet with one on a map lists the token's. */
export function Conditions({ ui, character }) {
  tokensSignal.value;
  const token = tokenForSheet(ui.state, character.id);
  const held = (token ?? character).conditions;
  const conds = Array.isArray(held) ? held : [];
  return h(Fragment, null, [
    h('div', { class: 'section-header' }, 'Conditions'),
    conds.length
      ? h('div', { class: 'sheet-conditions-list' },
          conds.map((c) => h('span', { key: c, class: 'sheet-condition-pill' }, conditionLabel(ui.state.settings?.systemConfig, c))))
      : h('div', { class: 'entity-subtitle entity-subtitle--none sheet-conditions--none' }, 'None active'),
    tableLookOn() && token && ui.state.canEditEntity?.(character) && h('button', {
      type: 'button', class: 'dbt dbt--sm', onClick: () => ui.mapRenderer?.showConditionDialog?.(token.id),
    }, 'Change conditions'),
  ]);
}

export function Defenses({ character }) {
  // Ruleset-agnostic: any combination of damage_resistances,
  // damage_immunities, damage_vulnerabilities, condition_immunities
  // can be present. Each field is a free-form string ("fire", "cold;
  // non-magical weapons", "frightened, paralyzed"). Hide the section
  // entirely if none are set so a stat block with no defenses
  // doesn't leave a stray header.
  const fields = [
    ['Resistances',       character.damage_resistances],
    ['Immunities',        character.damage_immunities],
    ['Vulnerabilities',   character.damage_vulnerabilities],
    ['Conditions Immune', character.condition_immunities],
  ].filter(([, v]) => typeof v === 'string' && v.trim().length > 0);
  if (fields.length === 0) return null;
  return h(Fragment, null, [
    h('div', { class: 'section-header' }, 'Defenses'),
    h('div', { class: 'defenses' },
      fields.map(([label, value]) => h('div', { key: label, class: 'defenses__row' }, [
        h('span', { class: 'defenses__label' }, `${label}: `),
        h('span', { class: 'defenses__value' }, value),
      ]))),
  ]);
}

export function PrivateNotes({ ui, character }) {
  const userId = ui?.state?.widgetManager?.userId
    || ui?.widgetManager?.userId
    || ui?.clientManager?.userId
    || null;
  const roomId = ui?.widgetManager?.roomId
    || ui?.clientManager?.roomId
    || ui?.state?.roomId
    || null;
  const entityId = character?.id;
  const initial = (userId && roomId && entityId)
    ? getPrivateNote(userId, roomId, entityId)
    : '';
  const onBlur = (e) => {
    if (!userId || !roomId || !entityId) return;
    setPrivateNote(userId, roomId, entityId, e.target.value);
  };
  return h('div', { class: 'private-notes-container' }, [
    h('div', { class: 'section-header' }, 'Your private notes'),
    h('textarea', {
      class: 'form-input private-notes-textarea',
      placeholder: 'Just for you. Stored locally, never sent to other players or the server.',
      defaultValue: initial,
      onBlur,
      'aria-label': 'Private notes (local only)',
    }),
  ]);
}

export function Notes({ ui, character }) {
  return h(Fragment, null, [
    h('div', { class: 'section-header' }, 'Notes'),
    character?.notes
      ? h(TrustedMarkup, {
          class: 'handout-content char-notes',
          html: renderMarkdown(character.notes),
        })
      : h(EmptyState, { message: 'No notes yet.' }),
    ui && h(PrivateNotes, { ui, character }),
  ]);
}

export function StressBoxes({ ui, character }) {
  const boxes = ui.state.settings.systemConfig?.harm_model?.boxes ?? [];
  const checked = character.stress ?? boxes.map(() => false);
  return h(Fragment, null, [
    h('div', { class: 'section-header' }, 'Stress'),
    h('div', {
      class: 'row-sm stress-row',
    }, boxes.map((capacity, i) => h('label', {
        key: i,
        class: 'stack stress-box',
      }, [
        h('input', {
          type: 'checkbox',
          checked: checked[i] === true,
          onChange: (e) => {
            const next = boxes.map((_, j) => checked[j] === true);
            next[i] = e.target.checked;
            ui.patchEntity?.(character.id, { stress: next });
          },
        }),
        h('span', { class: 'muted-small' }, capacity),
      ]))),
  ]);
}

export function Aspects({ character }) {
  const aspects = Array.isArray(character.aspects) ? character.aspects : [];
  return h(Fragment, null, [
    h('div', { class: 'section-header' }, 'Aspects'),
    aspects.length === 0
      ? h('div', { class: 'entity-subtitle entity-subtitle--none' }, 'None')
      : h('ul', { class: 'char-sheet__bullet-list' },
          aspects.map((a, i) => h('li', { key: i }, a))),
  ]);
}

/**
 * `wounds` - a counted track when the section names a `field` (the same
 * keys as `resource_pool`), otherwise the list in `character.wounds`.
 */
export function Wounds({ ui, character, config }) {
  if (config?.field) return h(ResourcePool, { ui, character, config });
  const wounds = Array.isArray(character.wounds) ? character.wounds : [];
  return h(Fragment, null, [
    h('div', { class: 'section-header' }, 'Wounds'),
    wounds.length === 0
      ? h('div', { class: 'entity-subtitle entity-subtitle--none' }, 'None')
      : h('ul', { class: 'char-sheet__bullet-list' },
          wounds.map((w, i) => h('li', { key: i }, `${w.tier} (${w.amount})`))),
  ]);
}

/**
 * `personality` - generic free-form identity block. Reads optional
 * string fields off the character; renders one labeled line each.
 * Editable in the entity form; read-only here.
 *
 *   { kind: 'personality', label?: string, fields?: [{ field, label }, …] }
 *
 * Without `fields`, defaults to the D&D 5e shape (alignment / background
 * / ideals / bonds / flaws). Pass an explicit list to compose for
 * non-D&D systems.
 */
export function Personality({ character, config }) {
  const fields = Array.isArray(config?.fields) ? config.fields : [
    { field: 'alignment',  label: 'Alignment'  },
    { field: 'background', label: 'Background' },
    { field: 'ideals',     label: 'Ideals'     },
    { field: 'bonds',      label: 'Bonds'      },
    { field: 'flaws',      label: 'Flaws'      },
  ];
  const present = fields.filter((f) => {
    const v = character?.[f.field];
    return typeof v === 'string' && v.trim().length > 0;
  });
  if (present.length === 0) return null;
  return h('section', { class: 'narrative-section', 'aria-label': config?.label ?? 'Personality' }, [
    h('div', { class: 'section-header' }, config?.label ?? 'Personality'),
    h('div', { class: 'narrative-slots' }, present.map((f) => h('div', {
      key: f.field,
      class: 'narrative-slots__row',
    }, [
      h('span', { class: 'narrative-slots__label' }, f.label),
      h('span', { class: 'narrative-list__text' }, character[f.field]),
    ]))),
  ]);
}
