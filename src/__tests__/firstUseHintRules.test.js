import { describe, it, expect } from 'vitest';
import {
  FIRST_USE_HINT, FIRST_USE_STEPS, hintsTriggered, isFogTool,
} from '../ui/first-use-hints.js';
import { TOOL_GROUPS } from '../utils/constants.js';
import { FOG_BRUSH_TOOLS, MARQUEE_MODES } from '../utils/ui-constants.js';

const idle = { isGM: true, group: TOOL_GROUPS.NAVIGATION, tool: 'pointer', oneShot: null, combatActive: false };

describe('isFogTool', () => {
  it('is true for the two fog brushes and the reveal and hide boxes', () => {
    expect(isFogTool(FOG_BRUSH_TOOLS.REVEAL, null)).toBe(true);
    expect(isFogTool(FOG_BRUSH_TOOLS.HIDE, null)).toBe(true);
    expect(isFogTool('pointer', { kind: 'area', mode: MARQUEE_MODES.REVEAL })).toBe(true);
    expect(isFogTool('pointer', { kind: 'area', mode: MARQUEE_MODES.HIDE })).toBe(true);
  });
  it('is false for other tools and for selecting tokens', () => {
    expect(isFogTool('wall', null)).toBe(false);
    expect(isFogTool('pointer', { kind: 'area', mode: MARQUEE_MODES.SELECT })).toBe(false);
    expect(isFogTool('pointer', null)).toBe(false);
  });
});

describe('hintsTriggered', () => {
  it('has nothing for a GM on the Navigation group with no fog tool and no combat', () => {
    expect(hintsTriggered(idle)).toEqual([]);
  });
  it('names Map setup when the GM group is open', () => {
    expect(hintsTriggered({ ...idle, group: TOOL_GROUPS.GM })).toEqual([FIRST_USE_HINT.MAP_SETUP]);
  });
  it('names the fog hint for a fog tool', () => {
    expect(hintsTriggered({ ...idle, tool: FOG_BRUSH_TOOLS.REVEAL })).toEqual([FIRST_USE_HINT.FOG]);
  });
  it('names the combat hint once combat is on', () => {
    expect(hintsTriggered({ ...idle, combatActive: true })).toEqual([FIRST_USE_HINT.COMBAT]);
  });
  it('lists several in order: combat, then fog, then Map setup', () => {
    const all = { ...idle, group: TOOL_GROUPS.GM, tool: FOG_BRUSH_TOOLS.HIDE, combatActive: true };
    expect(hintsTriggered(all)).toEqual([FIRST_USE_HINT.COMBAT, FIRST_USE_HINT.FOG, FIRST_USE_HINT.MAP_SETUP]);
  });
  it('has nothing for a player', () => {
    const all = { ...idle, isGM: false, group: TOOL_GROUPS.GM, tool: FOG_BRUSH_TOOLS.HIDE, combatActive: true };
    expect(hintsTriggered(all)).toEqual([]);
  });
});

describe('FIRST_USE_STEPS', () => {
  const sets = Object.entries(FIRST_USE_STEPS);

  it('has one set per hint', () => {
    expect(Object.keys(FIRST_USE_STEPS).sort()).toEqual(Object.values(FIRST_USE_HINT).sort());
  });
  it.each(sets)('%s has two or three steps, each with an anchor, a title and a short body', (_id, steps) => {
    expect(steps.length).toBeGreaterThanOrEqual(2);
    expect(steps.length).toBeLessThanOrEqual(3);
    for (const s of steps) {
      expect(s.anchor).toMatch(/^[a-z-]+$/);
      expect(s.title.length).toBeGreaterThan(0);
      expect(s.body.length).toBeLessThanOrEqual(140);
    }
  });
  it('uses no em or en dashes', () => {
    const text = JSON.stringify(FIRST_USE_STEPS);
    expect(text).not.toMatch(new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`));
  });
});
