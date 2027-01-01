/**
 * FloatingPopup - popup primitive for the chat-shell revamp.
 *
 * One of the three panel states:
 *   closed  → not mounted
 *   popup   → this component, anchored above the composer
 *   docked  → DockSlot
 *
 * Semantics borrowed from rpglog (Prose Pals) `.floating-popup`:
 *   - ESC closes (unless pinned)
 *   - outside mousedown closes (unless pinned)
 *   - pin button toggles `pinned` so power users can keep dice / init
 *     open while typing
 *   - focus traps inside the popup while open; restores to opener on close
 *   - portals to <body> so stacking context is independent of the shell
 *
 * Reuses `trapFocusIn` from src/ui/modal-focus.js for tab-cycle behavior.
 */

import { h } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState, useId } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { trapFocusIn, FOCUSABLE } from '../modal-focus.js';
import { PinIcon } from '../icons/index.jsx';

const ANCHOR_GAP = 6;
const VIEWPORT_PAD = 8;
const MOBILE_BREAKPOINT = 768;

function computeAnchorStyle(anchorEl, popupEl, placement, anchorGap = ANCHOR_GAP) {
  if (!anchorEl || typeof window === 'undefined' || window.innerWidth <= MOBILE_BREAKPOINT) return null;
  const a = anchorEl.getBoundingClientRect();
  const pw = popupEl?.offsetWidth || 280;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (placement === 'top-end') {
    const right = Math.max(VIEWPORT_PAD, Math.min(vw - a.right, vw - pw - VIEWPORT_PAD));
    const bottom = Math.max(VIEWPORT_PAD, Math.min(vh - a.top + anchorGap, vh - 80));
    return { inset: 'auto', right: `${right}px`, bottom: `${bottom}px`, transform: 'none', animation: 'none' };
  }
  if (placement === 'bottom-end') {
    const right = Math.max(VIEWPORT_PAD, Math.min(vw - a.right, vw - pw - VIEWPORT_PAD));
    const top = Math.max(VIEWPORT_PAD, Math.min(a.bottom + anchorGap, vh - 80));
    return { inset: 'auto', right: `${right}px`, top: `${top}px`, transform: 'none', animation: 'none' };
  }
  const left = Math.max(VIEWPORT_PAD, Math.min(a.left, vw - pw - VIEWPORT_PAD));
  const top = Math.max(VIEWPORT_PAD, Math.min(a.bottom + anchorGap, vh - 80));
  return { inset: 'auto', left: `${left}px`, top: `${top}px`, transform: 'none', animation: 'none' };
}

/**
 * @param {{
 *   open: boolean,
 *   name: string,
 *   title: string,
 *   onClose: () => void,
 *   pinned?: boolean,
 *   onTogglePin?: () => void,
 *   size?: 'default' | 'wide' | 'full',
 *   anchorRef?: { current: Element | null },
 *   placement?: 'bottom-start' | 'top-end' | 'bottom-end',
 *   anchorGap?: number,
 *   children?: any,
 * }} props
 */
export function FloatingPopup({ open, name, title, onClose, pinned = false, onTogglePin, size, anchorRef, placement = 'bottom-start', anchorGap = ANCHOR_GAP, children }) {
  const popupRef = useRef(null);
  const previouslyFocusedRef = useRef(null);
  const [anchorStyle, setAnchorStyle] = useState(/** @type {Record<string, string> | null} */ (null));
  const titleId = useId();

  useLayoutEffect(() => {
    if (!open || !anchorRef?.current) {
      setAnchorStyle(null);
      return undefined;
    }
    const update = () => setAnchorStyle(computeAnchorStyle(anchorRef.current, popupRef.current, placement, anchorGap));
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, anchorRef, placement, anchorGap]);

  useEffect(() => {
    if (!open) return undefined;

    // Pinning runs this again with focus inside the popup, which is no place to return to.
    if (!popupRef.current?.contains(document.activeElement)) {
      previouslyFocusedRef.current = /** @type {HTMLElement|null} */ (document.activeElement);
    }

    const onKey = (e) => {
      if (e.key === 'Escape' && !pinned) {
        e.stopPropagation();
        onClose();
      }
    };
    const onOutside = (e) => {
      if (pinned) return;
      if (popupRef.current && !popupRef.current.contains(e.target)) {
        onClose();
      }
    };

    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onOutside);

    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onOutside);
    };
  }, [open, pinned, onClose]);

  // useEffect cleanup waits for the next paint and could take the focus back late.
  useLayoutEffect(() => {
    if (!open) return undefined;
    return () => {
      const prev = previouslyFocusedRef.current;
      if (prev && typeof prev.focus === 'function') {
        try { prev.focus(); } catch { /* element gone; ignore */ }
      }
    };
  }, [open, pinned, onClose]);

  useEffect(() => {
    if (pinned || !popupRef.current) return undefined;
    const cleanup = trapFocusIn(popupRef.current);
    if (!popupRef.current.contains(document.activeElement)) {
      const first = popupRef.current.querySelector(FOCUSABLE);
      first?.focus();
    }
    return cleanup;
  }, [pinned, open]);

  if (!open) return null;

  const popup = h('div', {
    ref: popupRef,
    class: 'floating-popup',
    role: 'dialog',
    'aria-labelledby': titleId,
    'aria-modal': 'false',
    'data-floating-popup': name,
    'data-anchored': anchorStyle ? 'true' : null,
    'data-pinned': pinned ? '' : null,
    'data-size': size || 'default',
    style: anchorStyle || undefined,
  }, [
    h('div', { class: 'floating-popup__title', key: 'title' }, [
      h('span', { id: titleId, class: 'floating-popup__title-text', key: 't' }, title),
      h('div', { class: 'floating-popup__title-actions', key: 'actions' }, [
        onTogglePin
          ? h('button', {
              key: 'pin',
              type: 'button',
              class: 'floating-popup__pin',
              'data-popup-pin': '',
              'aria-pressed': pinned ? 'true' : 'false',
              'aria-label': pinned ? 'Unpin' : 'Pin open',
              title: pinned ? 'Unpin' : 'Keep open',
              onClick: onTogglePin,
            }, h(PinIcon, {}))
          : null,
        h('button', {
          key: 'close',
          type: 'button',
          class: 'floating-popup__close',
          'data-popup-close': '',
          'aria-label': 'Close',
      title: 'Close',
          onClick: onClose,
        }, '×'),
      ]),
    ]),
    h('div', { class: 'floating-popup__body', key: 'body' }, children),
  ]);

  return createPortal(popup, document.body);
}
