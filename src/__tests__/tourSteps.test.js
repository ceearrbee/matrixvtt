import { describe, it, expect } from 'vitest';
import { GM_TOUR, PLAYER_TOUR, tourStepsFor } from '../ui/tour/tour-steps.js';

describe('tour steps', () => {
  it.each([['GM', GM_TOUR], ['player', PLAYER_TOUR]])('the %s tour has 4 to 6 steps', (_who, steps) => {
    expect(steps.length).toBeGreaterThanOrEqual(4);
    expect(steps.length).toBeLessThanOrEqual(6);
  });

  it.each([['GM', GM_TOUR], ['player', PLAYER_TOUR]])('every %s step has an anchor, title and body', (_who, steps) => {
    for (const s of steps) {
      expect(s.anchor, s.title).toMatch(/^[a-z-]+$/);
      expect(s.title.length).toBeGreaterThan(0);
      expect(s.body.length).toBeGreaterThan(0);
    }
    expect(new Set(steps.map((s) => s.anchor)).size).toBe(steps.length);
  });

  it('picks the list for the role', () => {
    expect(tourStepsFor(true)).toBe(GM_TOUR);
    expect(tourStepsFor(false)).toBe(PLAYER_TOUR);
  });

  it('the GM tour covers Map setup and the player tour does not', () => {
    expect(GM_TOUR.map((s) => s.anchor)).toContain('map-setup');
    expect(PLAYER_TOUR.map((s) => s.anchor)).not.toContain('map-setup');
  });

  it('no step mentions the retired Prep workspace', () => {
    for (const s of [...GM_TOUR, ...PLAYER_TOUR]) {
      expect(`${s.title} ${s.body}`, s.anchor).not.toMatch(/\bprep\b|alt\+p/i);
    }
  });
});
