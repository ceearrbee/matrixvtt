import { h } from 'preact';
import { useState, useRef, useEffect } from 'preact/hooks';
import { ToolButton } from './ToolButton.jsx';

const NAV_KEYS = ['ArrowDown', 'ArrowUp', 'Home', 'End'];

/**
 * A toolbar button with a menu. Down or a click opens it on the first row,
 * arrows move, Escape or a press outside closes it, and focus returns to
 * the button. `button` holds ToolButton props.
 * @param {{ menuId: string, menuLabel: string, items: import('./more-menu-items.js').MoreItem[], button: Record<string, any> }} props
 */
export function ToolMenu({ menuId, menuLabel, items, button }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);

  const rows = () => [...(wrap.current?.querySelectorAll('[role="menuitem"]') ?? [])];
  const focusButton = () => wrap.current?.querySelector('[aria-haspopup="menu"]')?.focus();
  const close = () => { setOpen(false); focusButton(); };

  useEffect(() => { if (open) rows()[0]?.focus(); }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onOutside = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', onOutside);
    return () => document.removeEventListener('pointerdown', onOutside);
  }, [open]);

  const onKeyDown = (e) => {
    if (open && e.key === 'Escape') {
      e.stopPropagation();
      close();
      return;
    }
    if (!NAV_KEYS.includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') setOpen(true);
      return;
    }
    const list = rows();
    const at = list.indexOf(/** @type {any} */ (document.activeElement));
    const last = list.length - 1;
    let next = 0;
    if (e.key === 'End') next = last;
    else if (e.key === 'ArrowDown') next = at === last ? 0 : at + 1;
    else if (e.key === 'ArrowUp') next = at <= 0 ? last : at - 1;
    list[next]?.focus();
  };

  // Focus moving to a known place outside closes it. A null target, which
  // Safari gives for a clicked button, is left to the press-outside listener.
  const onFocusOut = (e) => {
    if (open && e.relatedTarget && !wrap.current?.contains(e.relatedTarget)) setOpen(false);
  };

  return h('div', { class: 'dtb-more', ref: wrap, onKeyDown, onFocusOut }, [
    h(ToolButton, {
      ...button, active: open, 'aria-haspopup': 'menu', 'aria-expanded': String(open),
      ...(open ? { 'aria-controls': menuId } : {}),
      onClick: (e) => { e.stopPropagation(); if (open) close(); else setOpen(true); },
    }),
    open && h('div', { id: menuId, class: 'dtb-more__menu', role: 'menu', 'aria-label': menuLabel },
      items.map((item) => h('button', {
        key: item.key,
        type: 'button',
        role: 'menuitem',
        class: `dbt dbt--sm dtb-more__item${item.danger ? ' dbt--danger' : ''}`,
        title: item.title,
        ...item.attrs,
        onClick: (e) => {
          e.stopPropagation();
          if (!item.keepOpen) close();
          item.run();
        },
      }, [item.label, item.hint && h('kbd', { class: 'dtb-btn__key' }, item.hint)]))),
  ]);
}
