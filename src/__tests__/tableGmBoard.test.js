/** Every material of the Table look comes from a token. */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

const read = (name) => readFileSync(`${process.cwd()}/src/ui/${name}`, 'utf8');
const sheets = readdirSync(`${process.cwd()}/src/ui/table`).filter((f) => f.endsWith('.css') && f !== 'table-tokens.css');

describe.each(sheets.map((f) => [f, read(`table/${f}`)]))('%s', (_name, css) => {
  it('holds no picture and no colour function, so another look can swap them through tokens', () => {
    expect(css.match(/url\(|rgba?\(|hsla?\(/g) ?? []).toEqual([]);
  });
});
