/** The shared parts of the Table look: one drawing rule for every card and control, so a set only swaps pictures. */
import { describe, it, expect } from 'vitest';
import { globSync, readFileSync } from 'node:fs';
import { SETS } from './helpers/table-set.js';

const files = globSync('src/ui/table/**/*.css').filter((path) => !path.includes('/sets/')).map((path) => [path, readFileSync(path, 'utf8')]);
const PART = /var\(--table-(card|card-up|control|control-down|main|main-down|marker|marker-used|tab-front|tab-back)-image\)/g;

describe('the shared parts', () => {
  it.each(files.filter(([path]) => !path.endsWith('/parts.css')))('%s takes its parts from parts.css', (_path, css) => {
    expect(css.match(PART) ?? []).toEqual([]);
  });

  it('draws every part of the contract', () => {
    const css = readFileSync('src/ui/table/parts.css', 'utf8');
    const drawn = new Set([...css.matchAll(PART)].map(([, name]) => name));
    expect([...drawn].sort()).toEqual(['card', 'card-up', 'control', 'control-down', 'main', 'main-down', 'marker', 'marker-used', 'tab-back', 'tab-front']);
  });

  it.each(['parts.css', 'printed.css'])('%s needs no !important', (name) => {
    expect(readFileSync(`src/ui/table/${name}`, 'utf8')).not.toContain('!important');
  });

  it('has no picture of the old pad left in a set', () => {
    for (const { day } of SETS) expect(Object.keys(day).filter((n) => /pad|coil/.test(n))).toEqual([]);
  });
});
