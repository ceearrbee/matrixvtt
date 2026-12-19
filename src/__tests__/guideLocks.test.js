/**
 * isAreaLocked: what this client may not see while a guide with disclosure is on.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { guidesSignal, guideProgressSignal } from '../state/signals.js';
import { viewAsPlayerSignal } from '../state/ui-signals.js';
import { isAreaLocked } from '../ui/guides/guide-view.js';

const beat = (id, unlocks = []) => ({ id, title: id, text: '', unlocks, checks: [], choices: [] });
const guide = (over = {}) => ({
  id: 'g1', name: 'Intro', pace: 'gm', disclosure: true, beats: [beat('b1', ['chat']), beat('b2', ['dice'])], ...over,
});
const uiFor = (isGM) => /** @type {any} */ ({ state: { isGM: () => isGM }, widgetManager: { userId: '@me:s' } });
const running = (g, key = g.id) => {
  guidesSignal.value = new Map([[g.id, g]]);
  guideProgressSignal.value = new Map([[g.id, { beat_id: 'b1', done: [], active: true }], [key, { beat_id: 'b1', done: [], active: true }]]);
};

afterEach(() => {
  guidesSignal.value = new Map();
  guideProgressSignal.value = new Map();
  viewAsPlayerSignal.value = false;
});

describe('isAreaLocked', () => {
  it('locks nothing while no guide is on', () => {
    guidesSignal.value = new Map([['g1', guide()]]);
    expect(isAreaLocked(uiFor(false), 'dice')).toBe(false);
  });

  it('locks a player out of every area the current and finished beats have not unlocked', () => {
    running(guide());
    expect(isAreaLocked(uiFor(false), 'dice')).toBe(true);
    expect(isAreaLocked(uiFor(false), 'chat')).toBe(false);
  });

  it('follows the progress: finishing a beat adds its unlocks', () => {
    running(guide());
    guideProgressSignal.value = new Map([['g1', { beat_id: 'b2', done: ['b1'], active: true }]]);
    expect(isAreaLocked(uiFor(false), 'dice')).toBe(false);
  });

  it('locks nothing without disclosure', () => {
    running(guide({ disclosure: false }));
    expect(isAreaLocked(uiFor(false), 'dice')).toBe(false);
  });

  it('never locks the GM of a gm-paced guide, until the GM looks as a player', () => {
    running(guide());
    expect(isAreaLocked(uiFor(true), 'dice')).toBe(false);
    viewAsPlayerSignal.value = true;
    expect(isAreaLocked(uiFor(true), 'dice')).toBe(true);
  });

  it('locks a solo GM on a self-paced guide, so one person plays it with the same locks as a player', () => {
    running(guide({ pace: 'self' }), 'g1:@me:s');
    expect(isAreaLocked(uiFor(true), 'dice')).toBe(true);
  });

  it('ignores a guide that fails validation', () => {
    running(guide({ pace: 'warp' }));
    expect(isAreaLocked(uiFor(false), 'dice')).toBe(false);
  });
});
