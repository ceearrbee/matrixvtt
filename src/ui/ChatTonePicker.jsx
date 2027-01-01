/**
 * ChatTonePicker - popover anchored to the tone pill in the dice bar.
 *
 * Clicking a row sets `chatToneSignal.value = { name }` and closes; the
 * "No tone" row clears it. The custom row takes any name. Click-outside or
 * Escape closes the popover.
 *
 * The popover does not use ModalFactory - it is a lightweight inline
 * overlay anchored to a button. ModalFactory is for full-screen dialogs;
 * a tone picker is too short-lived to lock body scroll for.
 */

import { h } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { chatToneSignal } from '../state/ui-signals.js';
import { CHAT_TONES } from './chat-tones.js';
import { HelpIcon } from './HelpIcon.jsx';
import { trapFocusIn } from './modal-focus.js';

export function ChatTonePicker({ onClose }) {
  const rootRef = useRef(null);
  const previouslyFocusedRef = useRef(null);
  const [customName, setCustomName] = useState('');

  // useEffect cleanup waits for the next paint and could take the focus back late.
  useLayoutEffect(() => {
    previouslyFocusedRef.current = /** @type {HTMLElement|null} */ (document.activeElement);
    const cleanupTrap = rootRef.current ? trapFocusIn(rootRef.current) : undefined;

    const onDocClick = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) onClose?.();
    };
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
      cleanupTrap?.();
      const prev = previouslyFocusedRef.current;
      if (prev && typeof prev.focus === 'function') {
        try { prev.focus(); } catch { /* ignore */ }
      }
    };
  }, [onClose]);

  const pick = (tone) => {
    chatToneSignal.value = tone;
    onClose?.();
  };

  const submitCustom = () => {
    const name = customName.trim();
    if (!name) return;
    pick({ name });
  };

  return h('div', {
    class: 'tone-picker',
    role: 'dialog',
    'aria-label': 'Pick a speaking tone',
    ref: rootRef,
  }, [
    h('div', { class: 'tone-picker__header' }, [
      h('span', null, 'Tone'),
      h(HelpIcon, { term: 'tone' }),
    ]),
    h('div', { class: 'tone-picker__list', role: 'listbox' }, [
      h('button', {
        type: 'button',
        class: 'tone-picker__row tone-picker__row--clear',
        onClick: () => pick(null),
      }, 'No tone'),
      ...CHAT_TONES.map((t) => h('button', {
        key: t.name,
        type: 'button',
        class: 'tone-picker__row',
        role: 'option',
        onClick: () => pick(t),
      }, t.name)),
    ]),
    h('div', { class: 'tone-picker__custom' }, [
      h('div', { class: 'tone-picker__custom-label' }, 'Custom tone'),
      h('div', { class: 'tone-picker__custom-row' }, [
        h('input', {
          type: 'text',
          class: 'form-input',
          placeholder: 'e.g. Drunken',
          'aria-label': 'Custom tone name',
          value: customName,
          onInput: (e) => setCustomName(e.currentTarget.value),
          onKeyDown: (e) => { if (e.key === 'Enter') submitCustom(); },
        }),
        h('button', {
          type: 'button',
          class: 'dbt dbt--sm',
          onClick: submitCustom,
          disabled: customName.trim().length === 0,
        }, 'Use'),
      ]),
    ]),
  ]);
}
