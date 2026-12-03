import { describe, it, expect } from 'vitest';
import { keyReorderTarget } from '../ui/combat/initiative-keys.js';

describe('keyReorderTarget', () => {
  it('moves a row earlier on ArrowUp and ArrowLeft', () => {
    expect(keyReorderTarget('ArrowUp', 2, 4)).toBe(1);
    expect(keyReorderTarget('ArrowLeft', 2, 4)).toBe(1);
  });

  it('moves a row later on ArrowDown and ArrowRight', () => {
    expect(keyReorderTarget('ArrowDown', 1, 4)).toBe(2);
    expect(keyReorderTarget('ArrowRight', 1, 4)).toBe(2);
  });

  it('stops at either end of the order', () => {
    expect(keyReorderTarget('ArrowUp', 0, 4)).toBeNull();
    expect(keyReorderTarget('ArrowRight', 3, 4)).toBeNull();
  });

  it('ignores other keys', () => {
    expect(keyReorderTarget('Enter', 1, 4)).toBeNull();
  });
});
