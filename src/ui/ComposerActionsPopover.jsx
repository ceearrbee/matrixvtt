/**
 * ComposerActionsPopover - mobile-only floating popover anchored above
 * the composer, opened by the composer's Dice button. The dice, the
 * modifier, Adv/Dis and Roll show at once; everything else folds under
 * "More options".
 *
 * Renders the SAME controls the inline strip does, from
 * `composer/dice-controls.jsx`; only the layout differs (stacked
 * sections here, one flex row there). No business logic of its own.
 */
import { h } from 'preact';
import { SceneIcon } from './icons/index.jsx';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { activeSceneSignal } from '../state/ui-signals.js';

import { showSceneStartModal } from './SceneStartModal.js';
import { trapFocusIn } from './modal-focus.js';
import { Section } from './form-kit/Section.jsx';
import {
  DiceButtons, ModifierField, RollButton, DiceHelp, AdvantageButtons, ExtraRolls, ChatModePills,
} from './composer/dice-controls.jsx';

export function ComposerActionsPopover({ ui, selected, onSelectedChange, onClose }) {
  const rootRef = useRef(null);
  const previouslyFocusedRef = useRef(null);
  const scene = activeSceneSignal.value;

  // Outside-click + Escape close. Matches src/ui/ChatTonePicker.jsx - the
  // same pattern the header popovers use.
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

  return h('div', {
    ref: rootRef,
    class: 'composer-popover',
    role: 'dialog',
    'aria-label': 'Dice and speaking mode',
  }, [
    h('div', { class: 'composer-popover__section' }, [
      h('div', { class: 'composer-popover__label' }, ['Dice', h(DiceHelp, {})]),
      h('div', { class: 'composer-popover__row' }, ModifierField()),
      h('div', { class: 'composer-popover__dice-grid' },
        DiceButtons({ ui, selected, onSelect: onSelectedChange, size: ' dbt--sm' })),
      h('div', { class: 'composer-popover__row' }, [
        ...AdvantageButtons({ ui, size: ' dbt--sm' }),
        h(RollButton, { key: 'roll', ui, selected, size: ' dbt--sm composer-popover__roll' }),
      ]),
    ]),
    h(Section, { title: 'More options', advanced: true }, [
      h('div', { key: 'extras', class: 'composer-popover__row' }, ExtraRolls({ ui, size: ' dbt--sm', onAsk: onClose })),
      h('div', { key: 'mode', class: 'composer-popover__row' }, h(ChatModePills, {})),
      !scene && h('button', {
        key: 'scene',
        type: 'button',
        class: 'dbt dbt--sm composer-popover__roll',
        onClick: () => { onClose?.(); showSceneStartModal(ui); },
      }, [h(SceneIcon, {}), ' Start a scene']),
    ]),
  ]);
}
