/**
 * Pure stress-track arithmetic. With uniform 1-capacity boxes (Risus
 * dice lost) an N-point hit ticks N boxes; graduated boxes (FATE) take
 * the whole hit in the first free box big enough, or not at all.
 * `landed` is how much of the amount the track actually took.
 *
 * @param {boolean[]} boxes
 * @param {number[]} capacities
 * @param {number} amount
 * @param {{ heal?: boolean }} [opts]
 * @returns {{ boxes: boolean[], landed: number }}
 */
export function applyStressToBoxes(boxes, capacities, amount, { heal = false } = {}) {
  const next = [...boxes];
  if (heal) {
    let landed = 0;
    for (let i = next.length - 1; i >= 0 && landed < amount; i--) {
      if (next[i]) { next[i] = false; landed++; }
    }
    return { boxes: next, landed };
  }
  if (capacities.every((c) => c === 1)) {
    let landed = 0;
    for (let i = 0; i < next.length && landed < amount; i++) {
      if (!next[i]) { next[i] = true; landed++; }
    }
    return { boxes: next, landed };
  }
  for (let i = 0; i < capacities.length; i++) {
    if (!next[i] && capacities[i] >= amount) {
      next[i] = true;
      return { boxes: next, landed: amount };
    }
  }
  return { boxes: next, landed: 0 };
}
