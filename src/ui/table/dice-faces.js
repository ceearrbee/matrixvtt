/** Turns a roll result into the dice that lie on the table. */

const POOL = /(\d*)d(f|\d+)/gi;
export const MAX_DICE = 6;

const fudge = (v) => (v > 0 ? '+' : v < 0 ? '−' : '');

/** The dice that show one result. A d10 has a 0 for ten, and a d100 is two d10, one of them with tens. */
function diceFor(sides, value) {
  if (sides === 'f') return [{ sides, text: fudge(value) }];
  if (sides === '10') return [{ sides, text: String(value % 10) }];
  if (sides === '100') return [{ sides, text: `${Math.floor((value % 100) / 10)}0` }, { sides: '10', text: String(value % 10) }];
  return [{ sides, text: String(value) }];
}

/**
 * @param {{ expression: string, results: number[] }} roll
 * @returns {{ dice: Array<{ sides: string, text: string, dropped: boolean }>, more: number }}
 */
export function thrownDice({ expression, results }) {
  const pools = [...expression.matchAll(POOL)].map((m) => m[2].toLowerCase());
  // An exploding die adds rolls, so in a mixed pool a roll cannot be traced to its die.
  const each = [...expression.matchAll(POOL)].flatMap((m) => Array(Math.min(Number(m[1] || 1), results.length + 1)).fill(m[2].toLowerCase()));
  const known = each.length === results.length ? each : null;
  const keep = /k([hl])1\b/i.exec(expression)?.[1].toLowerCase();
  const kept = keep && results.indexOf(keep === 'h' ? Math.max(...results) : Math.min(...results));
  const dice = results.flatMap((value, i) => {
    const sides = known?.[i] ?? (pools.length === 1 ? pools[0] : '6');
    return diceFor(sides, value).map((die) => ({ ...die, dropped: keep ? i !== kept : false }));
  });
  return { dice: dice.slice(0, MAX_DICE), more: Math.max(0, dice.length - MAX_DICE) };
}

/** A second press on the same die adds one more of it. */
export function addDie(notation, face) {
  const [count, sides] = notation.split('d');
  return Number(sides) === face && Number(count) < MAX_DICE ? `${Number(count) + 1}d${face}` : `1d${face}`;
}
