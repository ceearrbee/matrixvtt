/**
 * The guide runner: where a user stands, how a beat advances, the target of a
 * check, which band a margin falls in, effects on a sheet and the areas still locked.
 */
import { describe, it, expect } from 'vitest';
import {
  progressKey, standing, runningGuide, currentBeat, advance, lockedAreas, checkTarget, resolveBand, fieldPatch,
} from '../engine/guide-runner.js';
import { GUIDE_AREAS } from '../utils/constants.js';

const beat = (id, over = {}) => ({ id, title: id, text: '', unlocks: [], checks: [], choices: [], ...over });
const guide = (over = {}) => ({
  id: 'g1', name: 'Intro', pace: 'gm', disclosure: true,
  beats: [beat('b1', { unlocks: ['chat'] }), beat('b2', { unlocks: ['dice'] }), beat('b3')], ...over,
});
const at = (beat_id, done = [], active = true) => ({ beat_id, done, active });

describe('progressKey', () => {
  it('is the guide id for gm pace and guide:user for self pace', () => {
    expect(progressKey(guide(), '@a:s')).toBe('g1');
    expect(progressKey(guide({ pace: 'self' }), '@a:s')).toBe('g1:@a:s');
  });
});

describe('standing', () => {
  it('is not running until the GM has started the guide', () => {
    expect(standing(guide(), new Map(), '@a:s').running).toBe(false);
    expect(standing(guide(), new Map([['g1', at('b1', [], false)]]), '@a:s').running).toBe(false);
  });

  it('reads the room position for gm pace', () => {
    const s = standing(guide(), new Map([['g1', at('b2', ['b1'])]]), '@a:s');
    expect(s).toEqual({ running: true, position: at('b2', ['b1']) });
  });

  it('starts a self-paced user on the first beat and then follows their own key', () => {
    const g = guide({ pace: 'self' });
    const started = new Map([['g1', at('b1')]]);
    expect(standing(g, started, '@a:s').position).toEqual(at('b1'));
    started.set('g1:@a:s', at('b3', ['b1', 'b2']));
    expect(standing(g, started, '@a:s').position.beat_id).toBe('b3');
    expect(standing(g, started, '@b:s').position.beat_id).toBe('b1');
  });

  it('stops a self-paced user who finished while the room guide stays on', () => {
    const g = guide({ pace: 'self' });
    const progress = new Map([['g1', at('b1')], ['g1:@a:s', at('b3', ['b1', 'b2', 'b3'], false)]]);
    expect(standing(g, progress, '@a:s').running).toBe(false);
    expect(standing(g, progress, '@b:s').running).toBe(true);
  });
});

describe('runningGuide', () => {
  it('finds the guide that is on, and none when all are off', () => {
    const guides = new Map([['g1', guide()], ['g2', guide({ id: 'g2' })]]);
    expect(runningGuide(guides, new Map([['g2', at('b1')]]), '@a:s').guide.id).toBe('g2');
    expect(runningGuide(guides, new Map(), '@a:s')).toBeNull();
  });
});

describe('currentBeat and advance', () => {
  it('falls back to the first beat for an unknown beat id', () => {
    expect(currentBeat(guide(), at('gone')).id).toBe('b1');
  });

  it('moves to the next beat and marks the current one done', () => {
    expect(advance(guide(), at('b1'))).toEqual(at('b2', ['b1']));
  });

  it('does not list a beat twice when it is revisited', () => {
    expect(advance(guide(), at('b1', ['b1'])).done).toEqual(['b1']);
  });

  it('jumps to a goto beat', () => {
    expect(advance(guide(), at('b1'), 'b3')).toEqual(at('b3', ['b1']));
  });

  it('ignores a goto to a beat that is not there', () => {
    expect(advance(guide(), at('b1'), 'nope').beat_id).toBe('b2');
  });

  it('finishes on the last beat: done, and no longer active', () => {
    expect(advance(guide(), at('b3', ['b1', 'b2']))).toEqual(at('b3', ['b1', 'b2', 'b3'], false));
  });
});

describe('lockedAreas', () => {
  const player = { isGM: false, viewAsPlayer: false };

  it('locks everything a beat has not unlocked yet', () => {
    expect(lockedAreas(guide(), at('b1'), player).sort()).toEqual(['combat', 'dice', 'handouts', 'maps', 'sheet']);
  });

  it('keeps the unlocks of beats already done and of the current beat', () => {
    expect(lockedAreas(guide(), at('b3', ['b1', 'b2']), player)).not.toContain('dice');
    expect(lockedAreas(guide(), at('b3', ['b1', 'b2']), player)).not.toContain('chat');
  });

  it('locks nothing when the guide has no disclosure', () => {
    expect(lockedAreas(guide({ disclosure: false }), at('b1'), player)).toEqual([]);
  });

  it('never locks a GM on a gm-paced guide, unless the GM is viewing as a player', () => {
    expect(lockedAreas(guide(), at('b1'), { isGM: true, viewAsPlayer: false })).toEqual([]);
    expect(lockedAreas(guide(), at('b1'), { isGM: true, viewAsPlayer: true })).toHaveLength(GUIDE_AREAS.length - 1);
  });

  it('locks the GM on a self-paced guide, so a solo user plays with the same locks as a player', () => {
    expect(lockedAreas(guide({ pace: 'self' }), at('b1'), { isGM: true, viewAsPlayer: false })).toHaveLength(GUIDE_AREAS.length - 1);
  });
});

describe('checkTarget', () => {
  const sheet = { attributes: { dx: 12 }, fp_current: '7', name: 'Ann' };

  it('takes a plain target plus the modifiers', () => {
    const check = { label: 'x', target: 10, modifiers: [{ label: 'dark', value: -2 }, { label: 'aim', value: 1 }], bands: [] };
    expect(checkTarget(check, null)).toEqual({ base: 10, target: 9 });
  });

  it('reads a sheet field by dotted path, including a number kept as text', () => {
    expect(checkTarget({ label: 'x', field: 'attributes.dx', modifiers: [], bands: [] }, sheet)).toEqual({ base: 12, target: 12 });
    expect(checkTarget({ label: 'x', field: 'fp_current', modifiers: [{ label: 'a', value: 1 }], bands: [] }, sheet).target).toBe(8);
  });

  it.each([['no character', null], ['a missing field', { name: 'x' }], ['a text field', { attributes: { dx: 'high' } }]])(
    'is null for a field check with %s', (_label, character) => {
      expect(checkTarget({ label: 'x', field: 'attributes.dx', modifiers: [], bands: [] }, character)).toBeNull();
    },
  );

  it('does not read inherited properties', () => {
    expect(checkTarget({ label: 'x', field: '__proto__.length', modifiers: [], bands: [] }, {})).toBeNull();
    expect(checkTarget({ label: 'x', field: 'constructor.length', modifiers: [], bands: [] }, {})).toBeNull();
  });
});

describe('resolveBand', () => {
  const bands = [{ min_margin: 5, text: 'great' }, { min_margin: 0, text: 'pass' }, { text: 'fail' }];

  it('takes the first band whose min_margin the margin reaches, highest first', () => {
    expect(resolveBand(bands, 7).text).toBe('great');
    expect(resolveBand(bands, 5).text).toBe('great');
    expect(resolveBand(bands, 0).text).toBe('pass');
    expect(resolveBand(bands, -1).text).toBe('fail');
  });

  it('is null when no band matches', () => {
    expect(resolveBand([{ min_margin: 0, text: 'pass' }], -3)).toBeNull();
    expect(resolveBand([], 3)).toBeNull();
  });
});

describe('fieldPatch', () => {
  const sheet = { fp_current: 5, fp_max: 10, hp_current: 3, character_points: 2, name: 'Ann' };

  it('adds the delta and clamps to 0 and to the max field of the same name', () => {
    expect(fieldPatch(sheet, [{ field: 'fp_current', delta: -9 }]).patch).toEqual({ fp_current: 0 });
    expect(fieldPatch(sheet, [{ field: 'fp_current', delta: 9 }]).patch).toEqual({ fp_current: 10 });
  });

  it('has no ceiling for a field without a max', () => {
    expect(fieldPatch(sheet, [{ field: 'character_points', delta: 40 }]).patch).toEqual({ character_points: 42 });
  });

  it('adds up several effects on one field', () => {
    expect(fieldPatch(sheet, [{ field: 'fp_current', delta: -2 }, { field: 'fp_current', delta: -2 }]).patch).toEqual({ fp_current: 1 });
  });

  it('skips clock effects, and fields that are not numbers on the sheet, and says which', () => {
    const result = fieldPatch(sheet, [{ clock_id: 'c', delta: 1 }, { field: 'name', delta: 1 }, { field: 'nope', delta: 1 }]);
    expect(result.patch).toEqual({});
    expect(result.skipped).toEqual(['name', 'nope']);
  });
});
