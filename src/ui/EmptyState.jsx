/**
 * EmptyState - a shared empty-state surface. Three render shapes
 * (all backward-compatible):
 *
 *   1. Legacy `message` - one paragraph.
 *   2. Editorial triplet - `eyebrow` + `heading` + `body`.
 *   3. Hero - `Icon` + `title` + `body` + optional primary `cta` +
 *      optional `secondary` button.
 *
 * All shapes share the same outer `[role="status"]` wrapper so
 * screen-readers announce the empty surface consistently.
 *
 * @param {object} props
 * @param {string} [props.message]   Legacy single-paragraph form.
 * @param {string} [props.eyebrow]   Small uppercase tracked label.
 * @param {string} [props.heading]   Work Sans heading.
 * @param {string} [props.title]     Alias of `heading`.
 * @param {string} [props.body]      Source Serif body copy.
 * @param {any} [props.Icon]         SVG icon component shown above the title.
 * @param {{ label: string, onClick: () => void }} [props.cta]
 * @param {{ label: string, onClick: () => void }} [props.secondary]
 * @param {boolean} [props.compact]
 */
import { h } from 'preact';

export function EmptyState({
  message = '', eyebrow = '', heading = '', title = '', body = '',
  Icon = null, cta = null, secondary = null, compact = false,
}) {
  const headingText = heading || title;
  const editorial = !!(eyebrow || headingText || body || Icon);
  const cls = compact ? 'empty-state empty-state--compact' : 'empty-state';
  return h('div', { class: cls, role: 'status' }, [
    !compact && Icon && h('div', { class: 'empty-state__glyph', 'aria-hidden': 'true' }, h(Icon, {})),
    editorial
      ? h('div', { class: 'empty-state__editorial' }, [
          eyebrow && h('span', { class: 'eyebrow' }, eyebrow),
          headingText && h('h3', { class: 'editorial-heading empty-state__title' }, headingText),
          !compact && body && h('p', { class: 'editorial-body' }, body),
        ])
      : h('p', { class: 'empty-state__msg' }, message),
    cta && h(
      'button',
      {
        type: 'button',
        class: 'dbt btn-primary empty-state__cta',
        onClick: cta.onClick,
      },
      cta.label,
    ),
    secondary && h(
      'button',
      {
        type: 'button',
        class: 'dbt dbt--sm empty-state__secondary',
        onClick: secondary.onClick,
      },
      secondary.label,
    ),
  ]);
}
