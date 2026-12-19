/**
 * The composer row: dice quick-roll, the latest result,
 * and the chat composer mounted beside them.
 *
 *   - Quick-roll (behind `Dice ▾`): d4 … d20, mod input, Roll button.
 *   - Extras (behind a second ▾): Adv, Dis, secret roll, save formula,
 *     macros.
 *   - The chat cluster itself lives in `composer/ChatCluster.jsx`.
 */

import { h } from 'preact';
import { useRef, useState, useEffect } from 'preact/hooks';
import { logVersionSignal } from '../state/ui-signals.js';
import { initiativeSignal } from '../state/signals.js';
import { QuickTray } from './QuickTray.jsx';
import { ComposerActionsPopover } from './ComposerActionsPopover.jsx';
import { useIsMobile } from './useIsMobile.js';
import { DiceIcon, PlayIcon } from './icons/index.jsx';
import { ChatCluster } from './composer/ChatCluster.jsx';
import { isAreaLocked } from './guides/guide-view.js';
import {
  DiceButtons, ModifierField, RollButton, DiceHelp, AdvantageButtons, ExtraRolls,
} from './composer/dice-controls.jsx';

/**
 * Dice-result sink. `ui._latestDiceResult` is built by
 * `updateDiceResult` in state-updater.js - expression, per-die results,
 * total, and label all route through `esc()`. Lock-in:
 * src/__tests__/diceResultEscaping.test.js.
 */
function DiceResult({ html }) {
  return h('div', {
    id: 'dice-result',
    class: 'dice-bar__result',
    'aria-live': 'polite',
    'aria-atomic': 'true',
    title: 'Latest roll result',
    // eslint-disable-next-line vtt/no-raw-html-interpolation -- roll HTML escapes name, total and label with esc() (diceResultEscaping.test.js)
    dangerouslySetInnerHTML: { __html: html },
  });
}

/** `dice: false` leaves only the message composer, for a shell with its own dice. */
export function DiceBar({ ui, dice = true }) {
  logVersionSignal.value;
  const diceBarRef = useRef(null);
  const [selected, setSelected] = useState('d20');
  const [extrasOpen, setExtrasOpen] = useState(false);
  // Composer cohesion pass: the inline dice quick-roll strip (d4..d20
  // + mod + Roll + ▾ extras) is collapsed by default behind a single
  // `Dice ▾` chip so the always-visible composer row reads as one
  // band instead of two. The toggle is session-local - power users
  // who want the strip always visible click once per session.
  const [diceStripOpen, setDiceStripOpen] = useState(false);
  // Mobile-only: the inline strip + QuickTray collapse behind a single
  // gear button that opens this popover anchored above the composer
  // (rpglog pattern). Desktop ignores `actionsOpen`.
  const isMobile = useIsMobile();
  const [actionsOpen, setActionsOpen] = useState(false);
  const combatActive = !!initiativeSignal.value?.active;
  // Track the live composer height so the floating popover sits just above
  // the input row regardless of whether the textarea grew to 2/3 lines.
  useEffect(() => {
    if (!isMobile) return undefined;
    const el = diceBarRef.current;
    if (!el || typeof ResizeObserver !== 'function') return undefined;
    const apply = () => el.style.setProperty('--composer-h', `${el.offsetHeight}px`);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isMobile]);
  const isGM = ui.state.isGM();
  const chatLocked = isAreaLocked(ui, 'chat');
  const showDice = dice && !isAreaLocked(ui, 'dice');
  const myTurn = typeof ui?._isMyCombatTurn === 'function' ? ui._isMyCombatTurn() : false;
  const canEndTurn = combatActive && (isGM || myTurn);

  // Mobile composer extras spliced into the chat cluster (single row): the
  // Dice button toggles the floating ComposerActionsPopover, and end-turn
  // surfaces inline only when combat is active for the GM or current turn
  // owner.
  const mobileExtras = isMobile && showDice ? [
    canEndTurn && h('button', {
      key: 'next-turn',
      type: 'button',
      class: 'dbt dbt--sm composer-next-turn',
      'aria-label': 'End turn',
      title: 'End turn',
      onClick: () => ui.nextTurn?.(),
    }, h(PlayIcon, {})),
    h('button', {
      key: 'actions-toggle',
      type: 'button',
      class: `dbt dbt--sm composer-action-toggle${actionsOpen ? ' dbt--active' : ''}`,
      'data-tour': 'dice',
      'aria-label': actionsOpen ? 'Close dice' : 'Open dice',
      'aria-expanded': String(actionsOpen),
      title: 'Dice, macros and speaking mode',
      onClick: () => setActionsOpen((v) => !v),
    }, [h(DiceIcon, { key: 'icon' }), ' Dice']),
  ] : null;

  const chat = ui.widgetManager?.isAppClient && !chatLocked && h(ChatCluster, {
    key: 'chat', ui, isGM, extras: mobileExtras, isMobile,
  });
  if (!showDice && chatLocked) return null;
  if (!showDice) return h('div', { class: 'dice-bar', ref: diceBarRef }, chat);

  return h('div', { class: 'dice-bar', ref: diceBarRef, role: 'toolbar', 'aria-label': 'Dice and chat' }, [
    !isMobile && h(QuickTray, { ui, key: 'quick-tray' }),
    !isMobile && h('button', {
      key: 'dice-toggle',
      type: 'button',
      class: `dbt dbt--sm${diceStripOpen ? ' dbt--active' : ''}`,
      'data-dice-strip-toggle': true,
      'data-tour': 'dice',
      'aria-expanded': String(diceStripOpen),
      'aria-label': diceStripOpen ? 'Hide dice toolbar' : 'Show dice toolbar',
      title: diceStripOpen ? 'Hide dice toolbar' : 'Show dice toolbar',
      onClick: () => setDiceStripOpen((v) => !v),
    }, diceStripOpen ? 'Dice ▴' : 'Dice ▾'),
    ...(diceStripOpen ? ModifierField() : []),
    ...(diceStripOpen ? DiceButtons({ ui, selected, onSelect: setSelected }) : []),
    diceStripOpen && h(RollButton, { key: 'roll', ui, selected }),
    diceStripOpen && h(DiceHelp, { key: 'dice-help' }),
    diceStripOpen && h('button', {
      type: 'button',
      class: `dbt${extrasOpen ? ' dbt--active' : ''}`,
      'data-dice-more': true,
      'aria-label': extrasOpen ? 'Hide extra dice tools' : 'Show extra dice tools',
      'aria-expanded': String(extrasOpen),
      title: 'More dice tools',
      onClick: () => setExtrasOpen((v) => !v),
    }, extrasOpen ? '▴' : '▾'),
    ...(diceStripOpen && extrasOpen ? [...AdvantageButtons({ ui }), ...ExtraRolls({ ui })] : []),
    h(DiceResult, { html: ui._latestDiceResult || '' }),
    chat,
    // Floating popover anchored above the composer (mobile only). Closed
    // on outside click + Escape from inside the popover component.
    isMobile && actionsOpen && h(ComposerActionsPopover, {
      ui,
      selected,
      onSelectedChange: setSelected,
      onClose: () => setActionsOpen(false),
    }),
  ]);
}
