/**
 * The composer's dice and speaking-mode
 * controls, declared once.
 *
 * The desktop strip lays these out in a single flex row inside
 * `.dice-bar`; the phone popover stacks them in labelled sections. Both
 * used to declare their own dice faces, mode list, modifier row and
 * extra-roll buttons - about sixteen duplicated declarations that drifted
 * apart. The layouts still differ; the controls do not.
 */

import { h } from 'preact';
import { useState } from 'preact/hooks';
import { rollVisibilitySignal, chatModeSignal, diceMacrosSignal } from '../../state/ui-signals.js';
import { ROLL_VISIBILITY_MODES } from '../roll-visibility.js';
import { HelpIcon } from '../HelpIcon.jsx';

const DICE = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'];

// `short` shows instead of `label` on very narrow screens; the button's
// accessible name stays the full label.
const CHAT_MODES = [
  { id: 'say', label: 'Say', title: 'Speak in character' },
  { id: 'describe', label: 'Describe', title: 'Describe an action in the third person' },
  { id: 'ooc', label: 'Out of character', short: 'OOC', title: 'Speak as yourself, out of character' },
];

/** One button per die face. `size` picks the strip or the popover metrics. */
export function DiceButtons({ ui, selected, onSelect, size = '' }) {
  return DICE.map((d) => h('button', {
    key: d,
    type: 'button',
    class: `dbt${size}${selected === d ? ' dbt--active' : ''}`,
    'data-dice': d,
    'aria-label': `Roll ${d}`,
    title: `Roll ${d}`,
    onClick: () => { onSelect?.(d); ui.rollDice?.(d); },
  }, d));
}

/** Modifier field. It sits before the dice because a die rolls the moment it is clicked. */
export function ModifierField() {
  return [
    h('label', { key: 'l', for: 'dice-modifier', class: 'dice-bar__mod-label', title: 'Dice modifier' }, 'mod'),
    h('input', {
      key: 'i', type: 'number', id: 'dice-modifier', class: 'dice-bar__mod-input',
      defaultValue: 0, 'aria-label': 'Dice modifier', title: 'Dice modifier',
    }),
    h(HelpIcon, { key: 'h', term: 'modifier', label: 'What the modifier does' }),
  ];
}

/** Rolls the selected die with the modifier. */
export function RollButton({ ui, selected, size = '' }) {
  return h('button', {
    type: 'button', class: `dbt${size}`, id: 'roll-dice',
    'aria-label': 'Roll selected die with modifier', title: 'Roll dice',
    onClick: () => ui.rollDice?.(selected),
  }, 'Roll');
}

export function DiceHelp() {
  return h(HelpIcon, { term: 'dice', label: 'How dice notation works' });
}

/** Adv and Dis, each only when the ruleset defines the roll. */
export function AdvantageButtons({ ui, size = '' }) {
  const rolls = ui.state?.settings?.systemConfig?.rolls ?? {};
  if (!rolls.advantage && !rolls.disadvantage) return [];
  return [
    rolls.advantage && h('button', {
      key: 'adv', type: 'button', class: `dbt${size}`, id: 'adv-roll-btn',
      title: 'Roll with advantage', 'aria-label': 'Roll with advantage',
      onClick: () => ui.rollWithAdvantage?.(),
    }, 'Adv'),
    rolls.disadvantage && h('button', {
      key: 'dis', type: 'button', class: `dbt${size}`, id: 'dis-roll-btn',
      title: 'Roll with disadvantage', 'aria-label': 'Roll with disadvantage',
      onClick: () => ui.rollWithDisadvantage?.(),
    }, 'Dis'),
    h(HelpIcon, { key: 'adv-help', term: 'advantage', label: 'What advantage and disadvantage mean' }),
  ];
}

/** Choosing does not roll, so the arrow keys can go through the list. */
function SavedRolls({ ui, macros, size }) {
  const [picked, setPicked] = useState('');
  const chosen = macros.includes(picked) ? picked : '';
  return [
    h('select', {
      key: 'list', id: 'dice-macros-select', class: 'dice-bar__macros',
      'aria-label': 'Saved dice macros', title: 'Saved macros',
      value: chosen,
      onChange: (e) => setPicked(e.currentTarget.value),
    }, [
      h('option', { key: '', value: '' }, macros.length ? 'Macros…' : 'No macros yet'),
      ...macros.map((f) => h('option', { key: f, value: f }, f)),
    ]),
    h('button', {
      key: 'roll', type: 'button', class: `dbt${size}`, 'aria-label': 'Roll the chosen macro', title: 'Roll the chosen macro',
      disabled: !chosen, onClick: () => ui.rollMacro?.(chosen),
    }, 'Roll'),
  ];
}

/**
 * Asking for a roll, roll visibility, saving the last roll, and rolling or deleting the saved macros.
 * @param {{ ui: any, size?: string, onAsk?: () => void }} props `onAsk` puts away what would cover the form.
 */
export function ExtraRolls({ ui, size = '', onAsk }) {
  const visibility = rollVisibilitySignal.value;
  const macros = diceMacrosSignal.value;
  const canUseGmRoom = ui.widgetManager?.canUseGmRoom?.() === true;
  return [
    ui.state?.isGM?.() && h('button', {
      key: 'ask', type: 'button', class: `dbt${size}`, onClick: () => { onAsk?.(); ui.askForRoll(); },
    }, 'Ask for a roll'),
    h('label', { key: 'vis-l', for: 'roll-visibility-select', class: 'dice-bar__mod-label' }, 'Who sees your rolls'),
    h('select', {
      key: 'vis', id: 'roll-visibility-select', class: 'dice-bar__macros',
      value: visibility,
      'aria-describedby': visibility === 'hidden' ? 'roll-visibility-note' : undefined,
      onChange: (e) => ui.setRollVisibility(e.target.value),
    }, ROLL_VISIBILITY_MODES.map((m) => h('option', {
      key: m.id, value: m.id, disabled: m.id === 'gm-room' && !canUseGmRoom,
    }, m.label))),
    h(HelpIcon, { key: 'vis-help', term: 'rollVisibility', label: 'What each roll visibility choice means' }),
    visibility === 'hidden' && h('span', {
      key: 'vis-note', id: 'roll-visibility-note', class: 'dice-bar__mod-label',
    }, 'Other chat apps still show it.'),
    h('button', {
      key: 'save', type: 'button', class: `dbt${size}`, id: 'save-formula-btn',
      title: 'Save your last roll as a macro',
      onClick: () => ui.saveCurrentFormula?.(),
    }, 'Save roll'),
    h(SavedRolls, { key: 'macros', ui, macros, size }),
    macros.length > 0 && h('details', { key: 'delete', class: 'dice-bar__macro-delete' }, [
      h('summary', null, 'Delete macros'),
      ...macros.map((f) => h('button', {
        key: f, type: 'button', class: `dbt${size}`,
        'aria-label': `Delete macro ${f}`, title: `Delete macro ${f}`,
        onClick: (e) => {
          // The pressed button goes away, so focus moves to the summary first.
          e.currentTarget.closest('details')?.querySelector('summary')?.focus();
          ui.deleteMacro?.(f);
        },
      }, [f, h('span', { 'aria-hidden': 'true' }, ' ×')])),
    ]),
  ];
}

/** Say / Describe / Out of character, the one place speaking mode is chosen. */
export function ChatModePills({ size = ' dbt--sm' }) {
  const mode = chatModeSignal.value;
  return h('div', { class: 'dice-bar__chat-mode', role: 'radiogroup', 'aria-label': 'Speaking mode' }, [
    ...CHAT_MODES.map((m) => h('button', {
      key: m.id,
      type: 'button',
      class: `dbt${size}${mode === m.id ? ' dbt--active' : ''}`,
      role: 'radio',
      'aria-checked': String(mode === m.id),
      'data-chat-mode': m.id,
      title: m.title,
      'aria-label': m.label,
      // preventDefault on mousedown keeps focus in the textarea so the
      // pill doesn't unmount on blur before the click event fires
      // (showChipStack is gated by composerFocused).
      onMouseDown: (e) => { e.preventDefault(); },
      onClick: () => { chatModeSignal.value = m.id; },
    }, m.short ? [
      h('span', { key: 'full', class: 'chat-mode__full' }, m.label),
      h('span', { key: 'short', class: 'chat-mode__short', 'aria-hidden': 'true' }, m.short),
    ] : m.label)),
    h(HelpIcon, { key: 'help', term: 'msgtype', label: 'What the speaking modes mean' }),
    mode === 'ooc' && h(HelpIcon, { key: 'ooc-help', term: 'ooc', label: 'What out of character means' }),
  ]);
}
