/**
 * The paper in front of you: name, hit points or stress, conditions and
 * ability numbers. Rolls live beside it, on the cards and the dice tray.
 */
import { h } from 'preact';
import { useRef } from 'preact/hooks';
import { ENTITY_TYPES } from '../../utils/constants.js';
import { conditionLabel } from '../../state/rulesets.js';
import { renderSectionList } from '../characterSheetSections.js';
import { attributeReadouts } from '../DynamicAttributes.jsx';
import { attributeText } from './cards.js';
import { seatSections, seatToken } from './seat.js';

function EmptyCard({ onChoose }) {
  return h('section', { class: 'sheet-card sheet-card--empty table-paper', 'aria-label': 'Sheet' }, [
    h('p', { class: 'sheet-card__empty' }, 'You have no character yet.'),
    onChoose && h('button', { type: 'button', class: 'dbt', onClick: onChoose }, 'Choose a character'),
  ]);
}

function Conditions({ ui, token }) {
  const systemConfig = ui.state.settings?.systemConfig;
  const onMap = ui.mapRenderer && token.map_id === ui.state.map?.id;
  const add = useRef(/** @type {HTMLButtonElement | null} */ (null));
  // A removed tag takes the focus with it, so the button that stays receives it.
  const remove = (c) => { ui.mapRenderer.removeCondition(token.id, c); add.current?.focus(); };
  return h('div', { class: 'sheet-card__conditions', role: 'group', 'aria-label': 'Conditions' }, [
    ...(token.conditions ?? []).map((c) => {
      const label = conditionLabel(systemConfig, c);
      return onMap
        ? h('button', {
          key: c, type: 'button', class: 'condition-tag', 'aria-label': `Remove ${label}`, title: `Remove ${label}`,
          onClick: () => remove(c),
        }, [label, h('span', { 'aria-hidden': 'true' }, ' ×')])
        : h('span', { key: c, class: 'condition-tag' }, label);
    }),
    onMap && h('button', {
      key: 'add', ref: add, type: 'button', class: 'condition-add', 'aria-label': 'Add condition',
      onClick: () => ui.mapRenderer.showConditionDialog(token.id),
    }, '+ Condition'),
  ]);
}

function Numbers({ ui, entity }) {
  return h('dl', { class: 'sheet-card__numbers' },
    attributeReadouts(ui.state.settings?.systemConfig, entity).map((attribute) => h('div', { key: attribute.key }, [
      h('dt', null, attribute.label),
      h('dd', null, attributeText(ui.state.settings?.systemConfig, attribute)),
    ])));
}

/** `children` lie between the conditions and the numbers. `numbers` false leaves the ability numbers out. */
export function SheetCard({ ui, entity, children = null, numbers = true, onChoose = undefined }) {
  if (!entity) return h(EmptyCard, { onChoose });
  const isNpc = entity.type === ENTITY_TYPES.NPC;
  const sections = seatSections(ui.state.settings?.systemConfig, entity);
  const token = seatToken(ui.state, entity);
  const subtitle = isNpc ? entity.creature_type : [entity.class_level, entity.species].filter(Boolean).join(', ');
  const openSheet = () => (isNpc ? ui.selectNPCById(entity.id) : ui.selectCharacterById(entity.id));

  return h('section', { class: 'sheet-card table-paper', 'data-tour': 'sheet', 'aria-label': `Sheet of ${entity.name}` }, [
    h('header', { class: 'sheet-card__head' }, [
      h('h2', { class: 'sheet-card__name', tabindex: -1 }, entity.name),
      subtitle && h('span', { class: 'sheet-card__sub' }, subtitle),
      h('button', { type: 'button', class: 'sheet-card__full', onClick: openSheet }, 'Full sheet'),
    ]),
    ...renderSectionList(ui, entity, sections.tracks),
    token && h(Conditions, { ui, token }),
    children,
    numbers && sections.hasAttributes && h(Numbers, { ui, entity }),
    ...renderSectionList(ui, entity, sections.stats),
  ]);
}
