import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');

// Files whose job is to hold colour values: the shared tables, the
// procedural map palettes, the CSS-variable fallbacks the canvas reads,
// and the dev log panel, which renders outside any theme.
const PALETTE_FILES = new Set([
  'src/utils/ui-constants.js',
  'src/map/generators/palettes.js',
  'src/map/theme-colors.js',
  'src/standalone/app-log.js',
]);

function sources(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== '__tests__') sources(full, out);
    } else if (/\.(js|jsx)$/.test(entry.name) && !/\.test\.jsx?$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('hex colours live in the colour tables', () => {
  it('no other source inlines a hex colour literal', () => {
    const inline = [];
    for (const file of sources(join(ROOT, 'src'))) {
      const rel = relative(ROOT, file);
      if (PALETTE_FILES.has(rel)) continue;
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (/['"`]#[0-9a-fA-F]{3,8}['"`]/.test(line)) inline.push(`${rel}:${i + 1}  ${line.trim()}`);
      });
    }
    expect(inline).toEqual([]);
  });
});
