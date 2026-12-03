// Inline styles follow DESIGN.md: no text under 12px, hairline borders,
// tokens instead of hex, and Table Blue selection without a side stripe.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

function* sourceFiles(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (name === '__tests__') continue;
    if (statSync(full).isDirectory()) yield* sourceFiles(full);
    else if (/\.jsx?$/.test(name)) yield full;
  }
}

function offenders(pattern) {
  const hits = [];
  for (const file of sourceFiles('src')) {
    readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      if (pattern.test(line)) hits.push(`${file}:${i + 1}`);
    });
  }
  return hits;
}

describe('inline style drift', () => {
  it('no inline text smaller than 12px', () => {
    expect(offenders(/font-size: ?(8|9|10|11)px|fontSize: ?'(8|9|10|11)px'/)).toEqual([]);
  });

  it('inline borders are hairlines', () => {
    expect(offenders(/border[a-z-]*: ?1px solid/)).toEqual([]);
  });

  it('the error boundary uses tokens only', () => {
    const src = readFileSync('src/ui/ErrorBoundary.jsx', 'utf8');
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,6}\b|rgba?\(/);
    expect(src).not.toMatch(/padding:32px/);
  });

  it('NPC avatars are not painted danger red', () => {
    expect(readFileSync('src/ui/EntityList.jsx', 'utf8')).not.toMatch(/char-card__avatar[^\n]*\n[^\n]*--color-text-danger/);
  });

  it('the active library row has no side stripe', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    const rule = css.slice(css.indexOf('.library-browser__row--active {'));
    expect(rule.slice(0, rule.indexOf('}'))).not.toMatch(/inset 2px 0/);
  });
});
