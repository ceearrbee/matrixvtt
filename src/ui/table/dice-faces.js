/** Turns a roll result into the dice that lie on the felt. */

const POOL = /(\d*)d(f|\d+)/gi;
const MAX_DICE = 6;

/** The dice waiting on the felt before a throw. */
export function waitingDice(notation) {
  const dice = [];
  for (const [, count, sides] of notation.matchAll(POOL)) {
    for (let i = 0; i < Number(count || 1) && dice.length < MAX_DICE; i += 1) {
      dice.push({ sides: sides.toLowerCase(), text: sides === '6' || /f/i.test(sides) ? '' : sides, dropped: false });
    }
  }
  return dice;
}

const fudge = (v) => (v > 0 ? '+' : v < 0 ? '−' : '');

/**
 * @param {{ expression: string, results: number[] }} roll
 * @returns {{ dice: Array<{ sides: string, text: string, dropped: boolean }>, more: number }}
 */
export function thrownDice({ expression, results }) {
  const pools = [...expression.matchAll(POOL)].map((m) => m[2].toLowerCase());
  // An exploding die adds rolls, so in a mixed pool a roll cannot be traced to its die.
  const known = pools.length === results.length ? pools : null;
  const keep = /k([hl])1\b/i.exec(expression)?.[1].toLowerCase();
  const kept = keep && results.indexOf(keep === 'h' ? Math.max(...results) : Math.min(...results));
  const dice = results.slice(0, MAX_DICE).map((value, i) => {
    const sides = known?.[i] ?? (pools.length === 1 ? pools[0] : '6');
    return { sides, text: sides === 'f' ? fudge(value) : String(value), dropped: keep ? i !== kept : false };
  });
  return { dice, more: Math.max(0, results.length - MAX_DICE) };
}

/** A second press on the same die adds one more of it. */
export function addDie(notation, face) {
  const [count, sides] = notation.split('d');
  return Number(sides) === face && Number(count) < MAX_DICE ? `${Number(count) + 1}d${face}` : `1d${face}`;
}
