/**
 * SheetHeader - shared header for the PC and NPC sheets.
 *
 * Hand-rolled per-sheet headers diverge (a styled .entity-header vs an
 * unstyled .sheet-header* structure with a different button size and
 * no avatar fallback). This unifies both onto .entity-header so they
 * read identically; each sheet still supplies its own action buttons
 * via `actions`.
 */
import { h } from 'preact';
import { initialsOf } from '../utils/format.js';
import { tableLookOn } from './look.js';

/** In the Table look, what was filled in stands on a line, and the word printed under it says what it is. */
function FormLines({ name, facts }) {
  const line = (value, label, cls = '') => h('div', { key: label, class: 'form-line' }, [
    h('span', { class: `form-line__value${cls}` }, value), h('span', { class: 'form-line__label' }, label),
  ]);
  return h('div', { class: 'entity-meta form-lines' }, [
    line(name, 'Name', ' entity-name'), ...facts.map((f) => line(f.value, f.label)),
  ]);
}

export function SheetHeader({
  variant,
  name,
  facts = [],
  imageUrl = null,
  onBack = null,
  actions = null,
  more = [],
}) {
  const form = tableLookOn();
  const filled = facts.filter((f) => f.value);
  const rare = more.filter(Boolean);
  const avatar = imageUrl
    ? h(
        'div',
        { class: `entity-avatar entity-avatar--${variant} entity-avatar--image` },
        h('img', { src: imageUrl, alt: '', loading: 'lazy' })
      )
    : h('div', { class: `entity-avatar entity-avatar--${variant}` }, initialsOf(name || ''));

  return h('div', { class: 'entity-header' }, [
    h('div', { class: 'entity-header__identity' }, [
      onBack && !form &&
        h(
          'button',
          {
            class: 'dbt dbt--sm',
            title: 'Back to list',
            'aria-label': 'Back to list',
            onClick: onBack,
          },
          '←'
        ),
      avatar,
      form ? h(FormLines, { name, facts: filled }) : h('div', { class: 'entity-meta' }, [
        h('div', { class: 'entity-name' }, name),
        filled.length > 0 && h('div', { class: 'entity-subtitle' }, filled.map((f) => f.value).join(' · ')),
      ]),
    ]),
    h('div', { class: 'sheet-header__actions' }, [
      form && onBack && h('button', { type: 'button', class: 'dbt dbt--sm', onClick: onBack }, 'Back to list'),
      actions,
      !form && rare,
      form && rare.length > 0 && h('details', { key: 'more', class: 'sheet-more' }, [
        h('summary', { class: 'dbt dbt--sm' }, 'More'), h('div', { class: 'sheet-more__list' }, rare),
      ]),
    ]),
  ]);
}
