/** The dice. One press on a die throws it. Options holds everything else, such as a pool of several dice. */
import { h } from 'preact';
import { useCallback, useRef, useState } from 'preact/hooks';
import { diceColorSignal, lastThrowSignal, rollVisibilitySignal } from '../../state/ui-signals.js';
import { ROLL_VISIBILITY_MODES } from '../roll-visibility.js';
import { FloatingPopup } from '../popups/FloatingPopup.jsx';
import { ModifierField, AdvantageButtons, ExtraRolls, DiceHelp } from '../composer/dice-controls.jsx';
import { rerollPool, rerollCheck } from '../narrative/reroll.js';
import { setAccessibilitySetting } from '../settings-helpers.js';
import { TOKEN_COLORS } from '../../utils/ui-constants.js';
import { dieStyle } from './dice-color.js';
import { addDie } from './dice-faces.js';
import { openCheck, shownTotal } from './felt.js';

const FACES = [4, 6, 8, 10, 12, 20];

/** Lies on its highest number. A d10 has a 0 for ten. */
const Die = ({ sides }) => h('span', { class: 'die', 'data-sides': String(sides), 'aria-hidden': 'true' }, h('b', null, sides === 10 ? '0' : String(sides)));

/** Several dice in one throw. Each press adds a die. */
function DicePool({ ui, color }) {
  const [pool, setPool] = useState('');
  return h('div', { class: 'dice-options', role: 'group', 'aria-label': 'Several dice', style: dieStyle(color) }, [
    h('div', { class: 'dice-tray__set', key: 'set' }, FACES.map((f) => h('button', {
      key: f, type: 'button', 'aria-label': `Add d${f}`, title: `Add d${f}`, onClick: () => setPool(addDie(pool, f)),
    }, h(Die, { sides: f })))),
    h('button', { key: 'roll', type: 'button', class: 'dbt btn-primary', disabled: !pool, onClick: () => ui.rollDice(pool) }, pool ? `Roll ${pool}` : 'Press dice to add them'),
    pool && h('button', { key: 'clear', type: 'button', class: 'dbt', onClick: () => setPool('') }, 'Clear'),
  ]);
}

/** Everyone sees a public roll in the colour its thrower chose. */
function DiceColor({ color }) {
  const choose = (value) => setAccessibilitySetting('dice_color', value);
  return h('div', { class: 'dice-options' }, [
    h('label', { key: 'pick' }, ['Colour of my dice ', h('input', { type: 'color', value: color ?? TOKEN_COLORS.PC_DEFAULT, onChange: (e) => choose(e.currentTarget.value) })]),
    diceColorSignal.value && h('button', { key: 'token', type: 'button', class: 'dbt', onClick: () => choose(null) }, "Use my token's colour"),
  ]);
}

export function DiceTray({ ui, entity, color }) {
  const { dice, rolls } = ui.state.settings?.systemConfig ?? {};
  const check = dice?.check ?? '1d20';
  const last = lastThrowSignal.value?.roll;
  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsBtnRef = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const closeOptions = useCallback(() => setOptionsOpen(false), []);
  const audience = ROLL_VISIBILITY_MODES.find((m) => m.id !== 'public' && m.id === rollVisibilitySignal.value)?.label;
  const open = openCheck(entity);
  const pool = open && !open.check.final && rerollPool(ui.state.settings?.systemConfig, entity);
  const isHidden = rollVisibilitySignal.value === 'hidden';
  const audienceBeforeSecret = useRef('public');
  const toggleSecret = () => {
    if (!isHidden) audienceBeforeSecret.current = rollVisibilitySignal.value;
    ui.setRollVisibility(isHidden ? audienceBeforeSecret.current : 'hidden');
  };

  return h('section', { class: 'dice-tray', 'data-tour': 'dice', 'aria-label': 'Dice', style: dieStyle(color) }, [
    h('div', { class: 'dice-tray__set', key: 'set' }, [
      !FACES.some((f) => check === `1d${f}`) && h('button', {
        key: 'check', type: 'button', class: 'dice-tray__check', 'aria-label': `Roll ${check}`, title: `Roll ${check}`, onClick: () => ui.rollDice(check),
      }, check),
      ...FACES.map((f) => h('button', {
        key: f, type: 'button', 'aria-label': `Roll d${f}`, title: `Roll d${f}`, onClick: () => ui.rollDice(`1d${f}`),
      }, h(Die, { sides: f }))),
    ]),
    h('div', { class: 'dice-tray__row', key: 'row' }, [
      ...ModifierField().slice(0, 2),
      // A narrower desk has these three only under Options.
      rolls?.advantage && h('button', {
        key: 'adv', type: 'button', class: 'dice-tray__button dice-tray__button--wide', 'aria-label': 'Roll with advantage', title: 'Roll with advantage',
        onClick: () => ui.rollWithAdvantage(),
      }, 'Adv'),
      rolls?.disadvantage && h('button', {
        key: 'dis', type: 'button', class: 'dice-tray__button dice-tray__button--wide', 'aria-label': 'Roll with disadvantage', title: 'Roll with disadvantage',
        onClick: () => ui.rollWithDisadvantage(),
      }, 'Dis'),
      ui.state.isGM() && h('button', {
        key: 'secret', type: 'button', class: 'dice-tray__button dice-tray__button--wide', 'aria-pressed': String(isHidden),
        'aria-label': 'Roll in secret (GM only)', title: 'Roll in secret (GM only)', onClick: toggleSecret,
      }, 'Secret'),
      h('button', {
        key: 'options', ref: optionsBtnRef, type: 'button', class: 'dice-tray__button', 'aria-haspopup': 'dialog', 'aria-expanded': String(optionsOpen),
        onMouseDown: (e) => e.stopPropagation(),
        onClick: () => setOptionsOpen((v) => !v),
      }, 'Options'),
      last && h('b', { key: 'last', class: 'dice-tray__last', title: last.label || last.expression }, `Last: ${shownTotal(last)}`),
      pool && h('button', {
        key: 'reroll', type: 'button', class: 'dice-tray__button', onClick: () => rerollCheck(ui, entity, pool, open),
      }, pool.reroll.label),
      audience && h('span', { key: 'audience', class: 'dice-tray__audience' }, audience),
    ]),
    optionsOpen && h(FloatingPopup, {
      key: 'options', open: true, name: 'dice-options', title: 'Dice options', onClose: closeOptions,
      anchorRef: optionsBtnRef, placement: 'top-end',
    }, [
      h(DicePool, { ui, color, key: 'pool' }),
      h('div', { class: 'dice-options', key: 'adv' }, [...AdvantageButtons({ ui }), h(DiceHelp, { key: 'help' })]),
      h('div', { class: 'dice-options', key: 'extra' }, ExtraRolls({ ui, onAsk: closeOptions })),
      h(DiceColor, { color, key: 'color' }),
    ]),
  ]);
}
