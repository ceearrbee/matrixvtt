import { describe, it, expect } from 'vitest';
import { clockSlices, clockLabel } from '../ui/clocks/clock-pie.js';

describe('clockSlices', () => {
  it('returns one wedge per segment', () => {
    expect(clockSlices(6, 0)).toHaveLength(6);
    expect(clockSlices(12, 3)).toHaveLength(12);
  });

  it('marks the first `filled` wedges as filled', () => {
    const slices = clockSlices(4, 3);
    expect(slices.map((s) => s.filled)).toEqual([true, true, true, false]);
  });

  it('starts at twelve o clock and runs clockwise', () => {
    const [first, second] = clockSlices(4, 0);
    expect(first.d).toBe('M50 50 L50 2 A48 48 0 0 1 98 50 Z');
    expect(second.d).toBe('M50 50 L98 50 A48 48 0 0 1 50 98 Z');
  });

  it('closes a two-segment clock into two half discs', () => {
    const [first, second] = clockSlices(2, 1);
    expect(first.d).toBe('M50 50 L50 2 A48 48 0 0 1 50 98 Z');
    expect(second.d).toBe('M50 50 L50 98 A48 48 0 0 1 50 2 Z');
  });
});

describe('clockLabel', () => {
  it('reads as name, filled and total', () => {
    expect(clockLabel({ name: 'Doom', filled: 3, segments: 6 })).toBe('Doom: 3 of 6');
  });
});
