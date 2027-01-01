/** The playthrough's status page: what it says about steps, errors and features not reached. */
import { describe, it, expect } from 'vitest';
import { uncovered, renderStatus } from '../../tests/live/playthrough/status.js';
import { inClassicLook } from '../../tests/live/playthrough/looks.js';
import { STORIES } from '../../tests/live/playthrough/story.js';
import { CHAPTERS } from '../ui/table/guide/guide-topics.js';

const topics = [{ id: 'fog', title: 'Fog' }, { id: 'pause', title: 'Pause the game' }];
const step = (rest) => ({ name: 'Fog lifts', who: 'GM', covers: ['fog'], state: 'passed', ...rest });

describe('playthrough status', () => {
  it('counts a feature only when a step that uses it passed', () => {
    expect(uncovered(topics, [step()]).map((t) => t.id)).toEqual(['pause']);
    expect(uncovered(topics, [step({ state: 'failed' })]).map((t) => t.id)).toEqual(['fog', 'pause']);
  });

  it('names the step in progress, who acts, and the totals', () => {
    const html = renderStatus({ topics, steps: [step(), step({ name: 'A pause', who: 'Player 1', state: 'running' })] });
    expect(html).toContain('Player 1: A pause');
    expect(html).toContain('1 passed, 0 failed, 1 to go');
  });

  it('shows the pictures of a step in the saved report only', () => {
    const steps = [step({ pictures: [{ file: 'picture-1-1.jpg', title: 'GM' }] })];
    expect(renderStatus({ topics, steps })).not.toContain('picture-1-1.jpg');
    expect(renderStatus({ topics, steps, videos: ['gm.webm'] })).toContain('src="picture-1-1.jpg"');
  });

  it('escapes error text', () => {
    const html = renderStatus({ topics, steps: [step({ state: 'failed', error: '<img src=x>' })] });
    expect(html).toContain('&lt;img src=x&gt;');
    expect(html).not.toContain('<img src=x>');
  });
});

describe('the story in the Table look', () => {
  it('uses every feature the guide explains', () => {
    const covered = new Set(STORIES.table.flatMap((s) => s.covers ?? []));
    expect(CHAPTERS.flatMap((c) => c.topics).map((t) => t.id).filter((id) => !covered.has(id))).toEqual([]);
  });
});

describe('the story in Classic', () => {
  const steps = [{ name: 'a', run: 'table' }, { name: 'b', run: 'table' }, { name: 'c', run: 'table' }];

  it('takes its own way for a step, leaves out what only the Table has, and keeps the rest', () => {
    expect(inClassicLook(steps, { a: 'classic', b: null })).toEqual([{ name: 'a', run: 'classic' }, { name: 'c', run: 'table' }]);
  });

  it('refuses a step nobody plays any more', () => {
    expect(() => inClassicLook(steps, { gone: null })).toThrow('gone');
  });
});
