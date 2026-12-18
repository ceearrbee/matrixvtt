/** Every bundled ruleset says which actions a turn has, so none falls back to another system's three. */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_ACTION_ECONOMY } from '../utils/constants.js';

const dir = join(process.cwd(), 'src/content/rulesets');
const load = (file) => JSON.parse(readFileSync(join(dir, file), 'utf8'));

describe('action_economy in bundled rulesets', () => {
  it.each(readdirSync(dir))('%s declares it', (file) => {
    expect(Array.isArray(load(file).action_economy)).toBe(true);
  });

  it('gives beads only to the system that counts actions', () => {
    const counting = readdirSync(dir).filter((file) => load(file).action_economy?.length > 0);
    expect(counting).toEqual(['dnd5e.json']);
    expect(load('dnd5e.json').action_economy).toEqual(DEFAULT_ACTION_ECONOMY);
  });
});
