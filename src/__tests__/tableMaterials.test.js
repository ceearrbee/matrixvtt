/** The Table look's objects take their colours from one file, and the map gets its own share of them. */
import { describe, it, expect } from 'vitest';
import { globSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';

const files = globSync('src/ui/table/**/*.css').map((path) => [basename(path), readFileSync(path, 'utf8')]);
const tokens = readFileSync('src/ui/table/table-tokens.css', 'utf8');

describe.each(files.filter(([name]) => name !== 'table-tokens.css'))('%s', (_name, css) => {
  it('names no colour of its own', () => {
    expect(css.match(/#[0-9a-f]{3,8}\b(?![-\w])/gi)?.filter((c) => /\d/.test(c)) ?? []).toEqual([]);
  });
});

describe('table tokens for the map', () => {
  it('hides fogged cells from players with a solid colour', () => {
    expect(tokens).toMatch(/--color-map-fog: #[0-9a-f]{6};/);
  });

  it('outlines token names and draws the edge of the map', () => {
    expect(tokens).toMatch(/--color-map-label-outline: /);
    expect(tokens).toMatch(/--color-map-edge-shadow: /);
  });
});
