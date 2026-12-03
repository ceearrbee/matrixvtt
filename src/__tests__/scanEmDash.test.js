/**
 * The house writing rule bans the em dash in everything the repo
 * authors: source, scripts, tests, docs and CI workflows. Vendored
 * third-party text (vendored skills, licence texts, generated
 * docs) keeps whatever punctuation its authors chose.
 */
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join, dirname } from 'node:path';

const SCRIPT = resolve(import.meta.dirname, '../../scripts/scan-bad-patterns.sh');
const EM_DASH = '\u2014';

function runOn(files) {
  const root = mkdtempSync(join(tmpdir(), 'scan-emdash-'));
  try {
    for (const dir of ['scripts', 'src', 'docs', '.github']) mkdirSync(join(root, dir));
    copyFileSync(SCRIPT, join(root, 'scripts', 'scan-bad-patterns.sh'));
    for (const [name, body] of Object.entries(files)) {
      mkdirSync(dirname(join(root, name)), { recursive: true });
      writeFileSync(join(root, name), body);
    }
    try {
      const out = execFileSync('bash', [join(root, 'scripts', 'scan-bad-patterns.sh')], { encoding: 'utf8' });
      return { code: 0, out };
    } catch (e) {
      return { code: e.status, out: `${e.stdout ?? ''}${e.stderr ?? ''}` };
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

describe('em dash gate', () => {
  const authored = [
    'src/ui/panel.js',
    'src/content/rulesets/dnd5e.json',
    'scripts/release.sh',
    'tests/e2e/map.spec.js',
    'docs/guide/config.js',
    'docs/SETUP.md',
    '.github/workflows/ci.yml',
    'README.md',
  ];

  for (const path of authored) {
    it(`fails on an em dash in ${path}`, () => {
      const { code, out } = runOn({ [path]: `one ${EM_DASH} two\n` });
      expect(out).toMatch(/em dash/i);
      expect(code).not.toBe(0);
    });
  }

  const vendored = [
    '.github/skills/vendor/scripts/palette.mjs',
    'docs/licences/third-party.md',
    'docs/examples/blank.md',
    'docs/.vitepress/cache/deps.js',
    'tests/node_modules/pkg/index.js',
  ];

  for (const path of vendored) {
    it(`leaves vendored ${path} alone`, () => {
      const { code } = runOn({ [path]: `one ${EM_DASH} two\n` });
      expect(code).toBe(0);
    });
  }

  it('passes on spaced hyphens', () => {
    const { code } = runOn({ 'src/ui/panel.js': '// one - two\n' });
    expect(code).toBe(0);
  });
});
