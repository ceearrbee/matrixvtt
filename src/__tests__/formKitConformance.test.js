/**
 * Forms build their buttons through FormFooter, so every dialog puts
 * Cancel left and the primary action right. No form outside the kit
 * may build its own form-actions markup.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const srcRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function sourceFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (name === '__tests__') continue;
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.jsx?$/.test(name)) out.push(full);
  }
  return out;
}

const files = sourceFiles(srcRoot).map((full) => ({
  rel: relative(srcRoot, full).split('\\').join('/'),
  text: readFileSync(full, 'utf8'),
}));

const rendersForm = (text) => /h\('form'|<form/.test(text);
const buildsActions = (text) => /form-actions/.test(text);
const usesKit = (text) => /from '[^']*form-kit\//.test(text);

describe('form kit conformance', () => {
  it('no form outside the kit builds its own form-actions markup', () => {
    const offenders = files
      .filter((f) => !f.rel.startsWith('ui/form-kit/'))
      .filter((f) => rendersForm(f.text) && buildsActions(f.text))
      .map((f) => f.rel);
    expect(offenders).toEqual([]);
  });

  it('kit forms put help in a visible line, never a label tooltip', () => {
    const offenders = files
      .filter((f) => usesKit(f.text))
      .filter((f) => /h\('label', \{[^}]*title:/.test(f.text))
      .map((f) => f.rel);
    expect(offenders).toEqual([]);
  });
});
