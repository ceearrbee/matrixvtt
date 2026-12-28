/** What a roll means under the active ruleset: result bands, raises and which total counts. */

/** How many full raise steps `total` lies above `target`. 0 where the ruleset has no raises. */
export function raisesOver(ruleset, total, target) {
  const step = ruleset?.dice?.raise;
  return step > 0 ? Math.max(0, Math.floor((total - target) / step)) : 0;
}

/** How far a check total beats its target: above 0 passes, below 0 fails. */
export function checkMargin(ruleset, total, target) {
  return ruleset?.dice?.target === 'at_or_under' ? target - total : total - target;
}

/**
 * 'success' or 'failure' of a check: by the band it reached, else against `target`. '' when neither tells.
 * @param {any} ruleset @param {number} total
 * @param {{ target?: number, outcome?: { key: string, final: boolean } | null }} by
 */
export function checkResult(ruleset, total, { target, outcome }) {
  if (outcome) {
    const lowest = outcome.final || ruleset.dice.outcomes.find((b) => b.key === outcome.key).min === undefined;
    return lowest ? 'failure' : 'success';
  }
  if (target === undefined) return '';
  return checkMargin(ruleset, total, target) >= 0 ? 'success' : 'failure';
}

const raiseText = (raises) => (raises === 1 ? '1 raise' : `${raises} raises`);

/** Every die shows 1, and the ruleset has a name for that. */
export function isCriticalFailure(ruleset, rolls) {
  return Boolean(ruleset?.dice?.all_ones) && rolls.length > 0 && rolls.every((r) => r === 1);
}

function bandFor(ruleset, total) {
  const bands = ruleset?.dice?.outcomes ?? [];
  const band = bands.find((b) => b.min === undefined || total >= b.min);
  if (!band) return null;
  const raises = band.min === undefined ? 0 : raisesOver(ruleset, total, band.min);
  return { key: band.key, label: raises ? `${band.label}, ${raiseText(raises)}` : band.label, final: false };
}

/**
 * The total that counts and its result. After a reroll `best` is the total
 * so far: the higher one counts, but a critical failure always does.
 * @param {any} ruleset
 * @param {{ total: number, rolls: number[] }} roll
 * @param {number} [best]
 * @returns {{ total: number, stands: boolean, outcome: { key: string, label: string, final: boolean } | null }}
 */
export function settleRoll(ruleset, { total, rolls }, best) {
  if (isCriticalFailure(ruleset, rolls)) {
    return { total, stands: false, outcome: { key: 'all_ones', label: ruleset.dice.all_ones, final: true } };
  }
  const stands = best !== undefined && best >= total;
  const counts = stands ? best : total;
  return { total: counts, stands, outcome: bandFor(ruleset, counts) };
}
