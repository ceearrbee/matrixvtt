import { h } from 'preact';

/**
 * One toolbar button: an icon, plus the tool's name and shortcut key
 * beside it when `labels` is on. Callers pass the aria-label, title and
 * data attributes; the visible label never replaces the accessible name.
 * @param {{ labels?: boolean, label?: string, keyHint?: string, active?: boolean, latched?: boolean, icon?: any,
 *   srName?: string, class?: string, [attr: string]: any }} props
 */
export function ToolButton({ labels = false, label, keyHint, active = false, latched = false, icon, srName, class: extra, ...attrs }) {
  const classes = ['dtb-btn', labels && 'dtb-btn--labelled', active && 'dtb-btn--active', extra];
  const latchAttrs = latched
    ? { 'data-latched': 'true', ...(attrs['aria-pressed'] === undefined ? { 'aria-pressed': String(Boolean(active)) } : {}) }
    : {};
  return h('button', { type: 'button', ...latchAttrs, ...attrs, class: classes.filter(Boolean).join(' ') }, [
    h('span', { class: 'dtb-btn__glyph', 'aria-hidden': 'true' }, icon),
    labels
      ? h('span', { class: 'dtb-btn__label' }, [label, keyHint && h('kbd', { class: 'dtb-btn__key' }, keyHint)])
      : srName && h('span', { class: 'sr-only' }, srName),
  ]);
}
