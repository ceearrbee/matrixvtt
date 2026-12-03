import { describe, it, expect } from 'vitest';
import { labelSignature } from '../map/label-signature.js';

const token = (over = {}) => ({ id: 't1', col: 2, row: 3, size: 1, name: 'Aria', ...over });

describe('labelSignature', () => {
  it('changes when a token moves to another cell', () => {
    const before = labelSignature([token()], new Map(), 1, 'm1');
    const after = labelSignature([token({ col: 4 })], new Map(), 1, 'm1');
    expect(after).not.toBe(before);
  });

  it('changes when the token row changes', () => {
    const before = labelSignature([token()], new Map(), 1, 'm1');
    const after = labelSignature([token({ row: 9 })], new Map(), 1, 'm1');
    expect(after).not.toBe(before);
  });

  it('changes when the active map changes', () => {
    const before = labelSignature([token()], new Map(), 1, 'm1');
    const after = labelSignature([token()], new Map(), 1, 'm2');
    expect(after).not.toBe(before);
  });

  it('changes with zoom and pin edits but not for unrelated fields', () => {
    const pins = new Map([['p1', { col: 1, row: 1, label: 'Inn' }]]);
    const base = labelSignature([token()], pins, 1, 'm1');
    expect(labelSignature([token()], pins, 2, 'm1')).not.toBe(base);
    const moved = new Map([['p1', { col: 2, row: 1, label: 'Inn' }]]);
    expect(labelSignature([token()], moved, 1, 'm1')).not.toBe(base);
    expect(labelSignature([token({ hp: 3 })], pins, 1, 'm1')).toBe(base);
  });
});
