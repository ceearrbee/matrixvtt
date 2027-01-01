/**
 * Preact modal shell.
 *
 * Owns the overlay + dialog markup, focus trap, body-scroll lock, the
 * capture-phase Escape handler, and the unsaved-changes guard. The actual
 * teardown (DOM removal + focus restore) is done by the `onClose` disposer
 * the caller gets from `openModal`; this component only decides *when* to
 * call it.
 */
import { h } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { FOCUSABLE, trapFocusIn } from './modal-focus.js';
import { lockBodyScroll, unlockBodyScroll } from './modal-scroll-lock.js';
import { openModal } from './modal-host.js';
import { readFieldValues } from './form-snapshot.js';

const FIELD = 'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])';

/** Some of them may be hidden, such as the input of a file, so each is tried until one takes the focus. */
function focusFirst(dialog) {
  const body = dialog.querySelector('.modal-body');
  for (const el of [...body.querySelectorAll(FIELD), ...body.querySelectorAll(FOCUSABLE), ...dialog.querySelectorAll(FOCUSABLE)]) {
    el.focus();
    if (document.activeElement === el) return;
  }
}

export function Modal({
  id,
  title,
  eyebrow = '',
  maxWidth = '600px',
  contentClass = '',
  closeOnOverlay = true,
  closeOnEscape = true,
  autoFocusSelector = null,
  isDirty = null,
  guardUnsaved = false,
  onClose = () => {},
  children = null,
}) {
  const dialogRef = useRef(null);
  // Keep the latest props reachable from the mount-time Escape listener
  // without re-registering it on every render.
  const handlers = useRef({ isDirty, onClose });
  handlers.current = { isDirty, onClose };
  const initialFields = useRef('');

  const hasUnsavedWork = () => {
    const { isDirty: dirty } = handlers.current;
    if (dirty && dirty()) return true;
    if (!guardUnsaved) return false;
    return readFieldValues(dialogRef.current) !== initialFields.current;
  };

  const requestClose = (guarded) => {
    const { onClose: close } = handlers.current;
    if (guarded && hasUnsavedWork()) {
      openModal((discardClose) =>
        h(Modal, { id: `${id}-discard-confirm`, title: 'Discard changes?', maxWidth: '400px', onClose: discardClose }, [
          h('p', { style: 'margin-bottom: var(--space-3xl);' }, 'You have unsaved changes. Discard them?'),
          h('div', { class: 'form-actions' }, [
            h('button', { type: 'button', class: 'dbt', onClick: discardClose }, 'Keep editing'),
            h('button', { type: 'button', class: 'dbt dbt--danger', onClick: () => { discardClose(); close?.(); } }, 'Discard'),
          ]),
        ]),
      );
      return;
    }
    close?.();
  };

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    lockBodyScroll();
    const releaseTrap = trapFocusIn(dialog);
    initialFields.current = readFieldValues(dialog);
    // One paint of latency lets the modal lay out before we focus, so the
    // screen reader announces the dialog rather than the trigger.
    const raf = requestAnimationFrame(() => {
      const wanted = autoFocusSelector && dialog.querySelector(autoFocusSelector);
      if (wanted) wanted.focus();
      else focusFirst(dialog);
    });
    let escHandler = null;
    if (closeOnEscape) {
      escHandler = (e) => {
        if (e.key !== 'Escape') return;
        if (!dialog?.isConnected) return;
        // Each open dialog listens here. Only the top one answers, and what lies behind hears nothing.
        if ([...document.querySelectorAll('.modal-overlay')].pop() !== dialog.parentElement) return;
        e.stopPropagation();
        requestClose(true);
      };
      // Capture phase: forms that stopPropagation() on keydown must not
      // block Escape from dismissing the modal.
      document.addEventListener('keydown', escHandler, { capture: true });
    }
    return () => {
      cancelAnimationFrame(raf);
      if (escHandler) document.removeEventListener('keydown', escHandler, { capture: true });
      releaseTrap();
      unlockBodyScroll();
    };
  }, []);

  const titleId = `${id}-title`;
  const headingClass = eyebrow ? 'editorial-heading editorial-heading--lg' : '';
  const onRootClick = (e) => {
    // Delegated close: any [data-modal-close] inside the dialog tears down
    // without the dirty guard (an explicit user dismissal).
    const closer = e.target?.closest?.('[data-modal-close]');
    if (closer) { requestClose(false); return; }
    if (closeOnOverlay && e.target === e.currentTarget) requestClose(true);
  };

  return h('div', { id, class: 'modal-overlay', onClick: onRootClick },
    h('div', {
      ref: dialogRef,
      class: `modal-content${contentClass ? ` ${contentClass}` : ''}`,
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': titleId,
      style: `max-width: ${maxWidth}`,
    }, [
      h('div', { class: 'modal-header' }, [
        // Onboarding surfaces are the only place DESIGN.md allows the
        // eyebrow; every other dialog leaves it empty.
        eyebrow && h('span', { class: 'eyebrow wizard-eyebrow' }, eyebrow),
        h('h2', { id: titleId, class: headingClass }, title),
        h('button', { type: 'button', class: 'modal-close', 'aria-label': 'Close', title: 'Close', onClick: () => requestClose(true) }, '✕'),
      ]),
      h('div', { class: 'modal-body' }, children),
    ]),
  );
}
