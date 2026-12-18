/**
 * The dice tray. Pick a die, press Roll to throw. The dice stay on the
 * faces they landed on until the next throw.
 */
import { h } from 'preact';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { VTT_EVENTS } from '../../utils/constants.js';
import { rollVisibilitySignal } from '../../state/ui-signals.js';
import { ROLL_VISIBILITY_MODES } from '../roll-visibility.js';
import { FloatingPopup } from '../popups/FloatingPopup.jsx';
import { ModifierField, AdvantageButtons, ExtraRolls, DiceHelp } from '../composer/dice-controls.jsx';
import { rerollPool, rerollCheck } from '../narrative/reroll.js';
import { waitingDice, thrownDice, addDie } from './dice-faces.js';
import { dieShape } from './die-shape.js';
import { feltSignal, openCheck } from './felt.js';

const FACES = [4, 6, 8, 10, 12, 20];

/** The number the tray shows and reads out: the system's own check total when it has one. */
const shownTotal = (roll) => roll.check?.total ?? roll.total;

function Die({ sides, text, dropped = false }) {
  const { outline, facets } = dieShape(sides);
  return h('svg', { class: 'die', viewBox: '0 0 32 32', 'aria-hidden': 'true', 'data-dropped': String(dropped) }, [
    h('polygon', { class: 'die__body', points: outline }),
    ...facets.map(({ points, light }) => h('polygon', {
      key: points, points, fill: light > 0 ? 'white' : 'black', 'fill-opacity': Math.abs(light),
    })),
    h('text', { x: 16, y: sides === '4' ? 24 : 20 }, text),
  ]);
}

function useLastThrow() {
  useEffect(() => {
    const onRoll = (e) => { feltSignal.value = { roll: e.detail, count: (feltSignal.value?.count ?? 0) + 1 }; };
    window.addEventListener(VTT_EVENTS.DICE_ROLL_RESULT, onRoll);
    return () => {
      window.removeEventListener(VTT_EVENTS.DICE_ROLL_RESULT, onRoll);
      feltSignal.value = null;
    };
  }, []);
  return /** @type {const} */ ([feltSignal.value, () => { feltSignal.value = null; }]);
}

function Felt({ notation, thrown, onThrow }) {
  const { dice, more } = thrown ? thrownDice(thrown.roll) : { dice: waitingDice(notation), more: 0 };
  return h('button', {
    type: 'button', class: 'felt', 'data-thrown': String(!!thrown), 'aria-label': `Roll ${notation}`, onClick: onThrow,
  }, [
    h('span', { class: 'felt__dice', key: thrown?.count ?? 'waiting' }, [
      ...dice.map((d, i) => h(Die, { key: i, ...d })),
      more > 0 && h('span', { class: 'felt__more' }, `and ${more} more`),
    ]),
    thrown
      ? h('span', { class: 'felt__text' }, [
        h('b', { class: 'felt__total' }, String(shownTotal(thrown.roll))),
        h('small', null, thrown.roll.label || thrown.roll.expression),
      ])
      : h('span', { class: 'felt__text' }, h('b', null, `Roll ${notation}`)),
  ]);
}

// `low` is a lowered desktop seat, which hides the row, so its box must not keep a value.
export function DiceTray({ ui, entity, color, phone = false, low = false }) {
  const check = ui.state.settings?.systemConfig?.dice?.check ?? '1d20';
  const [picked, setPicked] = useState(/** @type {string | null} */ (null));
  const [thrown, clearThrow] = useLastThrow();
  const [optionsOpen, setOptionsOpen] = useState(false);
  const closeOptions = useCallback(() => setOptionsOpen(false), []);
  const notation = picked ?? check;
  const audience = ROLL_VISIBILITY_MODES.find((m) => m.id !== 'public' && m.id === rollVisibilitySignal.value)?.label;
  const open = openCheck(entity);
  const pool = open && !open.check.final && rerollPool(ui.state.settings?.systemConfig, entity);
  const checkIsFace = FACES.some((f) => check === `1d${f}`);
  const pick = (next) => { setPicked(next); clearThrow(); };

  const set = h('div', { class: 'dice-tray__set' }, [
    !checkIsFace && h('button', {
      key: 'check', type: 'button', class: 'dice-tray__check', 'aria-label': `Pick ${check}`, onClick: () => pick(check),
    }, check),
    ...FACES.map((f) => h('button', {
      key: f, type: 'button', 'aria-label': `Pick d${f}`, title: `d${f}`, onClick: () => pick(addDie(picked ?? '', f)),
    }, h(Die, { sides: String(f), text: String(f) }))),
  ]);

  return h('section', { class: 'dice-tray table-plastic', 'data-tour': 'dice', 'aria-label': 'Dice', style: color ? { '--die': color } : undefined }, [
    !phone && set,
    h(Felt, { notation, thrown, onThrow: () => ui.rollDice(notation) }),
    pool && h('button', {
      key: 'reroll', type: 'button', class: 'dice-tray__options', onClick: () => rerollCheck(ui, entity, pool, open),
    }, pool.reroll.label),
    h('div', { class: 'dice-tray__row' }, [
      ...(low && !phone ? [] : ModifierField().slice(0, 2)),
      h('button', {
        key: 'options', type: 'button', class: 'dice-tray__options', 'aria-haspopup': 'dialog', 'aria-expanded': String(optionsOpen),
        onMouseDown: (e) => e.stopPropagation(),
        onClick: () => setOptionsOpen((v) => !v),
      }, 'Options'),
      audience && h('span', { key: 'audience', class: 'dice-tray__audience' }, audience),
    ]),
    h('div', { class: 'sr-only', 'aria-live': 'polite' },
      thrown ? `${thrown.roll.label || thrown.roll.expression}: ${shownTotal(thrown.roll)}` : ''),
    optionsOpen && h(FloatingPopup, { open: true, name: 'dice-options', title: 'Dice options', onClose: closeOptions }, [
      phone && h('div', { class: 'dice-options' }, set),
      h('div', { class: 'dice-options' }, [...AdvantageButtons({ ui }), h(DiceHelp, { key: 'help' })]),
      h('div', { class: 'dice-options' }, ExtraRolls({ ui })),
    ]),
  ]);
}
