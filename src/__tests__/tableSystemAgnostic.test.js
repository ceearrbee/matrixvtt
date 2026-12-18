/** The Table look reads labels from the active ruleset, so its folder names no game system. */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const rulesetDir = join(root, 'src/content/rulesets');
const tableDir = join(root, 'src/ui/table');

const names = readdirSync(rulesetDir).flatMap((file) => {
  const ruleset = JSON.parse(readFileSync(join(rulesetDir, file), 'utf8'));
  return [file.replace('.json', ''), ruleset.name, ruleset.meta?.name].filter(Boolean);
});
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const systemName = new RegExp(`\\b(${[...names, 'D&D', 'Dungeons', 'PbtA'].map(escapeRe).join('|')})\\b`, 'i');

describe('src/ui/table', () => {
  it('knows the bundled rulesets', () => {
    expect(names.length).toBeGreaterThanOrEqual(9);
  });

  it.each(readdirSync(tableDir, { recursive: true }).map(String).filter((f) => /\.\w+$/.test(f)))('%s names no game system', (file) => {
    expect(readFileSync(join(tableDir, file), 'utf8')).not.toMatch(systemName);
  });
});
