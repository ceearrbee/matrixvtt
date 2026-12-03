import { describe, it, expect } from 'vitest';
import { ESLint } from 'eslint';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

async function lintAs(filePath, code) {
  const eslint = new ESLint({ cwd: ROOT });
  const [result] = await eslint.lintText(code, { filePath: join(ROOT, filePath) });
  return result.messages.map((m) => m.ruleId);
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(relative(ROOT, full));
  }
  return out;
}

describe('lint gates cover the tree', () => {
  it('flags indirect eval, implied eval and the Function constructor in src', async () => {
    const rules = await lintAs('src/map/plant.js', [
      'export function a(code) { (0, eval)(code); }',
      "export function b(id) { setTimeout('go(' + id + ')', 0); }",
      'export function c(code) { return Function(code)(); }',
    ].join('\n'));
    expect(rules).toEqual(expect.arrayContaining(['no-eval', 'no-implied-eval', 'no-new-func']));
  });

  it('flags console use in src outside the logger modules', async () => {
    expect(await lintAs('src/map/plant.js', 'export const log = console.log;\n')).toContain('no-console');
    expect(await lintAs('src/utils/logger.js', 'export const log = console.log;\n')).not.toContain('no-console');
  });

  it('flags raw entity-type strings where ENTITY_TYPES exists', async () => {
    const rules = await lintAs('src/map/plant.js', [
      "export const a = (t) => t.type === 'npc';",
      "export const b = (t) => 'pc' !== t.type;",
      "export const c = { type: 'npc' };",
    ].join('\n'));
    expect(rules.filter((r) => r === 'no-restricted-syntax')).toHaveLength(3);
  });

  it('lints the service worker and the root config files', () => {
    const args = pkg.scripts.lint.split(/\s+/).map((a) => a.replace(/^'(.*)'$/, '$1'));
    expect(args).toEqual(expect.arrayContaining(['public/sw.js', '*.js', '*.mjs']));
    const stagedGlobs = Object.keys(pkg['lint-staged']).join(' ');
    expect(stagedGlobs).toMatch(/public\/sw\.js/);
    expect(stagedGlobs).toMatch(/\*\.\{js,mjs\}/);
  });

  it('runs the hygiene audit in check:ci', () => {
    expect(pkg.scripts['check:ci']).toMatch(/npm run audit:hygiene/);
  });

  it('keeps src to the extensions every gate reads', () => {
    const code = walk(join(ROOT, 'src')).filter((p) => /\.(m?[jt]sx?|cjs|cts|mts)$/.test(p));
    const outliers = code.filter((p) => !/\.(js|jsx)$/.test(p) && p !== 'src/globals.d.ts');
    expect(outliers).toEqual([]);
  });
});
