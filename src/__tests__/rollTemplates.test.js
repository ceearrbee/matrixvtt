import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expandFormula, fireFormulaRoll } from '../ui/dice-helpers.js';
import { rollInitiative } from '../ui/combat/start-combat.js';
import { DiceRoller } from '../dice-roller.js';
import { VTT_EVENTS } from '../utils/constants.js';

const RULESET_DIR = join(process.cwd(), 'src/content/rulesets');
const rulesets = readdirSync(RULESET_DIR)
  .filter((f) => f.endsWith('.json'))
  .map((f) => ({ file: f, rolls: JSON.parse(readFileSync(join(RULESET_DIR, f), 'utf8')).rolls ?? {} }));

const cases = rulesets.flatMap(({ file, rolls }) =>
  Object.entries(rolls).flatMap(([key, template]) => [
    [file, key, template, 3],
    [file, key, template, -2],
  ]));

describe('ruleset roll templates', () => {
  it.each(cases)('%s %s "%s" with %i rolls', (_file, _key, template, value) => {
    const formula = expandFormula({}, template, { bonus: Math.abs(value), mod: value, score: 8, pips: 1 });
    expect(() => new DiceRoller().roll(formula)).not.toThrow();
  });

  it('keeps the OpenD6 wild die and adds pips', () => {
    expect(expandFormula({}, '{bonus}d6w+{pips}', { bonus: 3, pips: 2 })).toBe('3d6w+2');
  });

  it('keeps the World of Darkness success target', () => {
    expect(expandFormula({}, '{bonus}d10>=8', { bonus: 4 })).toBe('4d10>=8');
  });

  it('signs a negative FATE bonus into one operator', () => {
    expect(expandFormula({}, '4dF+{bonus}', { bonus: -2 })).toBe('4dF-2');
  });

  it('fills a Savage Worlds trait die', () => {
    expect(expandFormula({}, '{1d{score}!|1d6!}+{bonus}', { bonus: 1, score: 8 })).toBe('{1d8!|1d6!}+1');
  });
});

describe('fireFormulaRoll', () => {
  afterEach(() => vi.restoreAllMocks());

  it('toasts a broken formula instead of rolling a d20', () => {
    expectConsoleError('[DiceHelpers] Failed to roll formula "1d20++2": Invalid dice formula: 1d20++2');
    const ui = { _toast: vi.fn(), diceRoller: new DiceRoller() };
    const heard = vi.fn();
    window.addEventListener(VTT_EVENTS.DICE_ROLL_RESULT, heard);
    fireFormulaRoll(ui, '1d20++2', 'Broken');
    window.removeEventListener(VTT_EVENTS.DICE_ROLL_RESULT, heard);
    expect(heard).not.toHaveBeenCalled();
    expect(ui._toast).toHaveBeenCalledWith(expect.stringContaining('1d20++2'), 'error');
  });
});

describe('start combat with FATE', () => {
  it('rolls a negative initiative bonus', async () => {
    const updateInitiative = vi.fn().mockResolvedValue(undefined);
    const npc = { id: 'n1', name: 'Goon', initiative_bonus: -2 };
    const ui = {
      _toast: vi.fn(),
      _getRollFormula: () => '4dF+{bonus}',
      _expandFormula: (t, ctx) => expandFormula({}, t, ctx),
      diceRoller: new DiceRoller(),
      state: {
        settings: { systemConfig: {} },
        activeMapId: 'm1',
        roomMapId: 'm1',
        tokens: new Map([['t1', { id: 't1', name: 'Goon', sheet_id: 'n1', map_id: 'm1' }]]),
        characters: new Map(),
        npcs: new Map([['n1', npc]]),
        updateInitiative,
      },
    };
    const errors = vi.fn();
    window.addEventListener(VTT_EVENTS.ERROR, errors);
    await rollInitiative(ui, 'randomize');
    window.removeEventListener(VTT_EVENTS.ERROR, errors);
    expect(errors).not.toHaveBeenCalled();
    const order = updateInitiative.mock.calls[0][0].order;
    expect(order[0].initiative).toBeGreaterThanOrEqual(-6);
    expect(order[0].initiative).toBeLessThanOrEqual(2);
  });
});
