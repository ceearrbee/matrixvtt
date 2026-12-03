/**
 * The game system as a list of cards: native radios in a fieldset, so
 * arrow keys and screen readers work with no extra code. Each card shows
 * the system's name and its one-sentence `meta.summary`.
 *
 * Shared by the create-campaign form and the setup wizard.
 */
import { h } from 'preact';
import { describeRulesetContent } from '../state/rulesets.js';

function RulesetCard({ id, slug, preset, checked, onChange }) {
  const summary = preset?.meta?.summary;
  return h('label', { class: `ruleset-card${checked ? ' ruleset-card--on' : ''}`, for: `${id}-${slug}` }, [
    h('input', {
      type: 'radio', id: `${id}-${slug}`, name: id, value: slug, checked,
      onChange: () => onChange(slug),
    }),
    h('span', { class: 'ruleset-card__text' }, [
      h('span', { class: 'ruleset-card__name' }, preset?.meta?.name ?? preset?.name ?? slug),
      summary && h('span', { class: 'ruleset-card__summary' }, summary),
    ]),
  ]);
}

/**
 * @param {{ id: string, presets: Record<string, any>, value: string,
 *   onChange: (slug: string) => void, legendExtra?: any }} props
 */
export function RulesetCards({ id, presets, value, onChange, legendExtra = null }) {
  return h('fieldset', { id, class: 'ruleset-cards' }, [
    h('legend', { class: 'form-label' }, ['Game system', legendExtra]),
    h('div', { class: 'ruleset-cards__list' }, Object.entries(presets).map(([slug, preset]) =>
      h(RulesetCard, { key: slug, id, slug, preset, checked: slug === value, onChange }))),
    h('p', { id: `${id}-note`, class: 'form-hint' }, describeRulesetContent(value, presets[value])),
    h('p', { class: 'form-hint' }, 'You can change this later in Settings.'),
  ]);
}
