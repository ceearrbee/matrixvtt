/** The dice of the last throw. They land over the whole table, catch no press, and clear by themselves. */
import { h } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { VTT_EVENTS } from '../../utils/constants.js';
import { prefersReducedMotion } from '../../utils/reduced-motion.js';
import { charactersSignal, npcsSignal, tokensSignal } from '../../state/signals.js';
import { diceColorSignal, lastThrowSignal, othersThrowSignal, selectedCharacterIdSignal, selectedNPCIdSignal, selectedTokenSignal, showThrow } from '../../state/ui-signals.js';
import { ThrownDie } from './ThrownDie.jsx';
import { MAX_DICE, thrownDice } from './dice-faces.js';
import { dieStyle } from './dice-color.js';
import { shownTotal } from './felt.js';
import { seatEntity, seatToken } from './seat.js';
import { bodyOf, filmOf } from './throw-film.js';
import { throwPlaces } from './throw-places.js';
import './dice-overlay.css';

/** The fall, at most 1.5 s for one die, and then 2.5 s to read it. */
const SHOWN_MS = 1500 + 2500;

const written = ({ expression, results }) => `${expression} (${results.join(', ')})`;

/** An attack brings the dice of its damage along. */
function diceOf(roll) {
  const thrown = [roll, roll.damage].filter(Boolean).map(thrownDice);
  const dice = thrown.flatMap((t) => t.dice);
  const more = thrown.reduce((sum, t) => sum + t.more, 0) + Math.max(0, dice.length - MAX_DICE);
  return { dice: dice.slice(0, MAX_DICE), more };
}

function Dice({ dice, color }) {
  const places = useMemo(() => throwPlaces(dice.length), []);
  return h('div', { 'aria-hidden': 'true' }, dice.map((die, i) => {
    const before = dice.slice(0, i).filter((d) => bodyOf(d.sides) === bodyOf(die.sides)).length;
    return h(ThrownDie, { ...die, key: i, film: filmOf(die.sides, before), order: i, place: places[i], color });
  }));
}

const labelOf = ({ who, label }) => (who ? `${who}: ${label || 'Roll'}` : label);

/** With `falling` dice it waits until the first ones lie still, so the number does not come before the throw. */
function Result({ roll, more, falling }) {
  const { damage } = roll;
  const label = labelOf(roll);
  return h('div', { class: 'throw-card', 'data-falling': String(falling) }, [
    h('strong', { key: 'total' }, String(shownTotal(roll))),
    h('div', { key: 'what' }, [
      label && h('b', { key: 'label' }, label),
      h('span', { key: 'dice' }, written(roll)),
      damage && h('b', { key: 'damage' }, `${damage.total}${damage.type ? ` ${damage.type}` : ''} damage`),
      damage && h('span', { key: 'damage-dice' }, written(damage)),
      more > 0 && h('span', { key: 'more' }, `and ${more} more dice`),
    ]),
  ]);
}

/** The card in one sentence. Its parts read out as one run of characters. */
function spokenRoll(roll) {
  const { damage } = roll;
  const harm = damage && `${damage.total}${damage.type ? ` ${damage.type}` : ''} damage`;
  return `${[`${labelOf(roll) || 'Roll'}: ${shownTotal(roll)}`, written(roll), harm].filter(Boolean).join('. ')}.`;
}

/**
 * True until the throw has been shown for its full time. One that comes while
 * `blocked` counts as shown, and so does one from before this look was opened.
 */
function useShowing(last, blocked = false) {
  const [shown, setShown] = useState(last);
  useEffect(() => {
    if (!last) return undefined;
    if (blocked) { setShown(last); return undefined; }
    const timer = setTimeout(() => setShown(last), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [last, blocked]);
  const showing = last !== null && last !== shown;
  return { showing, newDice: showing && last.count !== shown?.count };
}

export function DiceOverlay({ ui }) {
  charactersSignal.value; npcsSignal.value; tokensSignal.value;
  selectedTokenSignal.value; selectedCharacterIdSignal.value; selectedNPCIdSignal.value;
  const last = lastThrowSignal.value;
  const others = othersThrowSignal.value;
  const mine = useShowing(last);
  const theirs = useShowing(others, mine.showing);

  useEffect(() => {
    lastThrowSignal.value = null;
    const onRoll = (e) => showThrow(e.detail);
    window.addEventListener(VTT_EVENTS.DICE_ROLL_RESULT, onRoll);
    return () => {
      window.removeEventListener(VTT_EVENTS.DICE_ROLL_RESULT, onRoll);
      lastThrowSignal.value = null;
    };
  }, []);

  const showTheirs = theirs.showing && !mine.showing;
  const roll = (mine.showing && last.roll) || (showTheirs && others.roll);
  const { dice, more } = roll ? diceOf(roll) : { dice: [], more: 0 };
  const color = showTheirs ? roll.color : diceColorSignal.value ?? seatToken(ui.state, seatEntity(ui.state))?.color;
  return h('div', { class: 'dice-overlay', 'data-still': String(prefersReducedMotion()), style: dieStyle(color) }, [
    mine.newDice && h(Dice, { key: `mine-${last.count}`, dice, color }),
    showTheirs && h(Dice, { key: `theirs-${others.count}`, dice, color }),
    h('div', { key: 'status', role: 'status', class: 'sr-only' }, mine.showing && spokenRoll(roll)),
    // The story reads the rolls of other people out already.
    roll && h('div', { key: showTheirs ? `card-theirs-${others.count}` : `card-mine-${last.count}`, 'aria-hidden': 'true' }, h(Result, { roll, more, falling: showTheirs || mine.newDice })),
  ]);
}
