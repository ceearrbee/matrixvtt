/** The pure steps behind the guide editor: new guide and beat, edits, and what gates Save. */
import { describe, it, expect } from 'vitest';
import {
  blankGuide, blankBeat, patchBeat, moveBeat, toggleUnlock, formProblem, parseGuideJson,
} from '../ui/guides/guide-draft.js';

const beat = (id, over = {}) => ({ id, title: id, text: '', unlocks: [], checks: [], choices: [], ...over });
const guide = (over = {}) => ({ id: 'g-1', name: 'Intro', pace: 'gm', disclosure: false, beats: [beat('a'), beat('b')], ...over });

describe('blankGuide', () => {
  it('starts with one empty beat and the GM pace', () => {
    const made = blankGuide('guide-1');
    expect(made).toMatchObject({ id: 'guide-1', name: '', pace: 'gm', disclosure: false });
    expect(made.beats).toHaveLength(1);
  });
});

describe('blankBeat', () => {
  it('takes the first beat id nobody uses', () => {
    expect(blankBeat([beat('beat-1'), beat('beat-3')]).id).toBe('beat-2');
    expect(blankBeat([beat('beat-1'), beat('beat-2')]).id).toBe('beat-3');
  });
});

describe('patchBeat', () => {
  it('changes one beat and keeps its checks and choices', () => {
    const checks = [{ label: 'Spot', target: 10, modifiers: [], bands: [] }];
    const next = patchBeat([beat('a', { checks }), beat('b')], 0, { title: 'New' });
    expect(next[0]).toMatchObject({ title: 'New', checks });
    expect(next[1].title).toBe('b');
  });

  it('drops gm_text when it is blank', () => {
    const next = patchBeat([beat('a', { gm_text: 'secret' })], 0, { gm_text: '' });
    expect('gm_text' in next[0]).toBe(false);
  });
});

describe('moveBeat', () => {
  const ids = (beats) => beats.map((b) => b.id);
  it('swaps a beat with its neighbour', () => {
    expect(ids(moveBeat([beat('a'), beat('b'), beat('c')], 1, -1))).toEqual(['b', 'a', 'c']);
    expect(ids(moveBeat([beat('a'), beat('b'), beat('c')], 1, 1))).toEqual(['a', 'c', 'b']);
  });

  it('leaves the list alone at either end', () => {
    expect(ids(moveBeat([beat('a'), beat('b')], 0, -1))).toEqual(['a', 'b']);
    expect(ids(moveBeat([beat('a'), beat('b')], 1, 1))).toEqual(['a', 'b']);
  });
});

describe('toggleUnlock', () => {
  it('adds and removes an area, in the fixed area order', () => {
    expect(toggleUnlock(['sheet'], 'dice')).toEqual(['dice', 'sheet']);
    expect(toggleUnlock(['dice', 'sheet'], 'dice')).toEqual(['sheet']);
  });
});

describe('formProblem', () => {
  it('is null for a guide that can run', () => {
    expect(formProblem(guide())).toBeNull();
  });

  it('asks for a name and for a title on each beat', () => {
    expect(formProblem(guide({ name: '  ' }))).toMatch(/name/i);
    expect(formProblem(guide({ beats: [beat('a'), beat('b', { title: '' })] }))).toMatch(/beat 2.*title/i);
  });

  it('reports what the guide schema refuses, such as a choice to a beat that is gone', () => {
    const choices = [{ label: 'Go', feedback: '', goto_beat_id: 'gone' }];
    expect(formProblem(guide({ beats: [beat('a', { choices })] }))).toMatch(/goto_beat_id/);
  });
});

describe('parseGuideJson', () => {
  it('reads a valid guide', () => {
    expect(parseGuideJson(JSON.stringify(guide())).guide).toMatchObject({ id: 'g-1' });
    expect(parseGuideJson(JSON.stringify(guide())).problem).toBeUndefined();
  });

  it('names a syntax error', () => {
    expect(parseGuideJson('{ nope').problem).toMatch(/not valid JSON/);
  });

  it('names the field the guide schema refuses', () => {
    expect(parseGuideJson(JSON.stringify(guide({ pace: 'fast' }))).problem).toMatch(/pace/);
  });

  it('refuses a check that has both a field and a target', () => {
    const checks = [{ label: 'x', field: 'str', target: 3, modifiers: [], bands: [] }];
    expect(parseGuideJson(JSON.stringify(guide({ beats: [beat('a', { checks })] }))).problem).toMatch(/field or a target/);
  });
});
