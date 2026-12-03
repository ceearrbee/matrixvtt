/**
 * Whole-table resets for the GM, folded under "More" so they sit out
 * of the way during a fight. They run the handlers the command palette
 * runs.
 */
import { h } from 'preact';
import { Section } from '../form-kit/Section.jsx';

export function GmBulkActions({ ui }) {
  return h(Section, { title: 'More', advanced: true }, h('div', { class: 'settings-btn-row' }, [
    h('button', { type: 'button', class: 'dbt dbt--sm', onClick: () => ui.healAll?.() }, 'Heal all'),
    h('button', { type: 'button', class: 'dbt dbt--sm', onClick: () => ui.clearAllConditions?.() }, 'Clear conditions'),
  ]));
}
