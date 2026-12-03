import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SRC = resolve(import.meta.dirname, '..');
const FILES = [
  'map/layers/tokens.js',
  'map/layers/pins.js',
  'map/actions/pins.js',
  'ui/InitiativeEntry.jsx',
];
const SHARED_DEFAULTS = /'#(666|666666|e6c84a|5BB8E8)'/i;

describe('token and pin defaults come from TOKEN_COLORS', () => {
  for (const file of FILES) {
    it(`${file} does not inline a shared default color`, () => {
      const offenders = readFileSync(resolve(SRC, file), 'utf8')
        .split('\n')
        .filter((line) => SHARED_DEFAULTS.test(line));
      expect(offenders).toEqual([]);
    });
  }
});
