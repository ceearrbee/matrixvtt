// Keep/drop with zero counts keeps or drops nothing, and an exploded die
// counts as one die (its chain total) when choosing which dice to keep.
import { describe, it, expect } from 'vitest';
import { rollNotation } from '../engine/roll.js';

function seqRng(values) {
  let i = 0;
  return () => values[i++ % values.length];
}

const d6 = (face) => (face - 1) / 6;

describe('rollNotation keep/drop edges', () => {
  it('dh0 and dl0 keep every die', () => {
    for (const n of ['3d6dh0', '3d6dl0']) {
      const r = rollNotation(n, { rng: seqRng([d6(1), d6(4), d6(5)]) });
      expect(r.total).toBe(10);
    }
  });

  it('kh0 and kl0 keep no dice', () => {
    for (const n of ['3d6kh0', '3d6kl0']) {
      const r = rollNotation(n, { rng: seqRng([d6(1), d6(4), d6(5)]) });
      expect(r.kept).toEqual([]);
      expect(r.total).toBe(0);
    }
  });

  it('keeps an exploded die as its whole chain', () => {
    const r = rollNotation('2d6!kh1', { rng: seqRng([d6(6), d6(2), d6(5)]) });
    expect(r.rolls).toEqual([6, 2, 5]);
    expect(r.kept).toEqual([8]);
    expect(r.total).toBe(8);
  });

  it('drops an exploded die as a whole', () => {
    const r = rollNotation('2d6!dh1', { rng: seqRng([d6(6), d6(3), d6(5)]) });
    expect(r.kept).toEqual([5]);
    expect(r.total).toBe(5);
  });

  it('success pools still count each exploded roll on its own', () => {
    const r = rollNotation('2d10!>=8', { rng: seqRng([0.95, 0.75, 0.1]) });
    expect(r.rolls).toEqual([10, 8, 2]);
    expect(r.successes).toBe(2);
  });
});
