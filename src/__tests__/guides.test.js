/**
 * Guides: schema, GM-only writers, the progress write gate and collection registration.
 */
import { describe, it, expect, vi } from 'vitest';
import { StateManager } from '../state/StateManager.js';
import { KEYED_COLLECTIONS } from '../state/stateManager-yjs-bridges.js';
import { exportCampaign, importCampaign } from '../state/campaign-sync.js';
import { validateGuide, validateGuideProgress } from '../utils/schemas/guide.js';
import { validateStateEvent } from '../utils/schemas.js';
import { EVENT_TYPES, GUIDE_AREAS } from '../utils/constants.js';
import { VTTError, ErrorType } from '../utils/errorHandling.js';

const ME = '@me:s';
const OTHER = '@other:s';

function mkSM({ gm = true, user = ME } = {}) {
  const widgetManager = { sendStateEvent: vi.fn(), userId: user, isWidgetStub: true, roomId: '!r:s' };
  const sm = new StateManager(widgetManager, null);
  if (gm) sm.powerLevels = { users: { [user]: 50 } };
  return sm;
}

const band = (over = {}) => ({ text: 'ok', effects: [], ...over });
const check = (over = {}) => ({ label: 'Dodge', target: 10, modifiers: [], bands: [band()], ...over });
const beat = (id, over = {}) => ({ id, title: id, text: 'Read this.', unlocks: [], checks: [], choices: [], ...over });
const guide = (over = {}) => ({ id: 'g1', name: 'Intro', pace: 'self', disclosure: false, beats: [beat('b1')], ...over });

describe('validateGuide', () => {
  it('accepts a full guide', () => {
    const full = guide({
      beats: [beat('b1', {
        gm_text: 'secret', unlocks: ['dice', 'sheet'],
        checks: [check({
          field: 'attributes.dx', target: undefined, math: 'Dodge is DX.', modifiers: [{ label: 'dark', value: -2 }],
          bands: [band({ min_margin: 0, effects: [{ field: 'fp_current', delta: -1 }, { clock_id: 'c1', delta: 1 }] }), band()],
        })],
        choices: [{ label: 'Wait', feedback: 'You wait.', goto_beat_id: 'b1' }],
      })],
    });
    expect(validateGuide(full)).toBe(true);
  });

  it.each([
    ['no beats', { beats: [] }],
    ['unknown pace', { pace: 'fast' }],
    ['id with a colon', { id: 'a:b' }],
    ['empty name', { name: '' }],
    ['non-boolean disclosure', { disclosure: 'yes' }],
    ['duplicate beat ids', { beats: [beat('b1'), beat('b1')] }],
    ['unknown unlock area', { beats: [beat('b1', { unlocks: ['inventory'] })] }],
    ['check with neither field nor target', { beats: [beat('b1', { checks: [{ label: 'x', modifiers: [], bands: [] }] })] }],
    ['effect with neither field nor clock', { beats: [beat('b1', { checks: [check({ bands: [band({ effects: [{ delta: 1 }] })] })] })] }],
    ['fractional delta on a clock', { beats: [beat('b1', { checks: [check({ bands: [band({ effects: [{ clock_id: 'c1', delta: 0.5 }] })] })] })] }],
    ['non-numeric delta', { beats: [beat('b1', { checks: [check({ bands: [band({ effects: [{ field: 'hp', delta: 'a' }] })] })] })] }],
    ['goto to a missing beat', { beats: [beat('b1', { choices: [{ label: 'x', feedback: 'y', goto_beat_id: 'nope' }] })] }],
  ])('rejects %s', (_label, over) => {
    expect(() => validateGuide(guide(over))).toThrow(VTTError);
  });

  it('is wired into validateStateEvent', () => {
    expect(() => validateStateEvent(EVENT_TYPES.GUIDE, guide({ pace: 'fast' }))).toThrow(VTTError);
  });

  it('names the six areas', () => {
    expect([...GUIDE_AREAS].sort()).toEqual(['chat', 'combat', 'dice', 'handouts', 'maps', 'sheet']);
  });
});

describe('validateGuideProgress', () => {
  it('accepts a position', () => {
    expect(validateGuideProgress({ beat_id: 'b1', done: [], active: true })).toBe(true);
  });

  it.each([
    ['no beat id', { done: [], active: true }],
    ['done not a list', { beat_id: 'b1', done: 'b1', active: true }],
    ['active not boolean', { beat_id: 'b1', done: [], active: 1 }],
  ])('rejects %s', (_label, value) => {
    expect(() => validateGuideProgress(value)).toThrow(VTTError);
  });

  it('is wired into validateStateEvent', () => {
    expect(() => validateStateEvent(EVENT_TYPES.GUIDE_PROGRESS, { beat_id: 1 })).toThrow(VTTError);
  });
});

describe('guide writers', () => {
  it('addGuide stores the guide for the GM and replaces the same id', async () => {
    const sm = mkSM();
    await sm.addGuide(guide());
    await sm.addGuide(guide({ name: 'Renamed' }));
    expect(sm.yjs.guidesMap.size).toBe(1);
    expect(sm.yjs.guidesMap.get('g1').name).toBe('Renamed');
  });

  it('addGuide rejects a player and an invalid guide', async () => {
    const player = mkSM({ gm: false });
    await expect(player.addGuide(guide())).rejects.toMatchObject({ type: ErrorType.PERMISSION });
    await expect(mkSM().addGuide(guide({ beats: [] }))).rejects.toThrow(VTTError);
    expect(player.yjs.guidesMap.size).toBe(0);
  });

  it('removeGuide deletes the guide and every progress key of it', async () => {
    const sm = mkSM();
    await sm.addGuide(guide());
    await sm.setGuideProgress('g1', { beat_id: 'b1', done: [], active: true });
    await sm.setGuideProgress(`g1:${ME}`, { beat_id: 'b1', done: [], active: true });
    await sm.setGuideProgress('g2', { beat_id: 'x', done: [], active: true });
    await sm.removeGuide('g1');
    expect([...sm.yjs.guideProgressMap.keys()]).toEqual(['g2']);
    expect(sm.yjs.guidesMap.size).toBe(0);
  });

  it('resetGuideProgress clears the room key and personal keys of one guide only', async () => {
    const sm = mkSM();
    await sm.setGuideProgress('g1', { beat_id: 'b1', done: [], active: true });
    await sm.setGuideProgress(`g1:${OTHER}`, { beat_id: 'b1', done: [], active: true });
    await sm.setGuideProgress('g10', { beat_id: 'b1', done: [], active: true });
    await sm.resetGuideProgress('g1');
    expect([...sm.yjs.guideProgressMap.keys()]).toEqual(['g10']);
  });
});

describe('guide progress write gate', () => {
  const position = { beat_id: 'b1', done: [], active: true };
  const withGuide = async (pace, opts) => {
    const gmSm = mkSM();
    await gmSm.addGuide(guide({ pace }));
    const sm = mkSM(opts);
    sm.yjs.guidesMap.set('g1', guide({ pace }));
    return sm;
  };

  it('lets the GM write any key', async () => {
    const sm = await withGuide('gm');
    await sm.setGuideProgress('g1', position);
    await sm.setGuideProgress(`g1:${OTHER}`, position);
    expect(sm.yjs.guideProgressMap.size).toBe(2);
  });

  it('lets a player write only their own key of a self-paced guide', async () => {
    const sm = await withGuide('self', { gm: false, user: OTHER });
    await sm.setGuideProgress(`g1:${OTHER}`, position);
    expect(sm.yjs.guideProgressMap.get(`g1:${OTHER}`)).toEqual(position);
  });

  it.each([
    ['the room key', 'g1'],
    ["another user's key", `g1:${ME}`],
    ['a key of an unknown guide', `nope:${OTHER}`],
  ])('refuses a player writing %s', async (_label, key) => {
    const sm = await withGuide('self', { gm: false, user: OTHER });
    await expect(sm.setGuideProgress(key, position)).rejects.toMatchObject({ type: ErrorType.PERMISSION });
    expect(sm.yjs.guideProgressMap.size).toBe(0);
  });

  it('refuses a player writing their own key of a gm-paced guide', async () => {
    const sm = await withGuide('gm', { gm: false, user: OTHER });
    await expect(sm.setGuideProgress(`g1:${OTHER}`, position)).rejects.toMatchObject({ type: ErrorType.PERMISSION });
  });

  it('refuses an invalid position', async () => {
    const sm = await withGuide('self');
    await expect(sm.setGuideProgress(`g1:${ME}`, { beat_id: 5 })).rejects.toThrow(VTTError);
  });

  it('refuses a player resetting progress', async () => {
    const sm = await withGuide('self', { gm: false, user: OTHER });
    await expect(sm.resetGuideProgress('g1')).rejects.toMatchObject({ type: ErrorType.PERMISSION });
  });
});

describe('guide collections', () => {
  it('ride the campaign export and import list', () => {
    expect(KEYED_COLLECTIONS).toEqual(expect.arrayContaining(['guides', 'guideProgress']));
  });

  it('survive a campaign export and import', () => {
    const sm = mkSM();
    sm.guides.set('g1', guide());
    sm.guideProgress.set('g1', { beat_id: 'b1', done: [], active: true });
    const data = exportCampaign(sm);
    expect(data.guides).toEqual([{ id: 'g1', ...guide() }]);
    const other = mkSM();
    importCampaign(other, data);
    expect(other.guides.get('g1').name).toBe('Intro');
    expect(other.guideProgress.get('g1').beat_id).toBe('b1');
  });

  it('are cleared by clearAll', async () => {
    const sm = mkSM();
    await sm.addGuide(guide());
    await sm.setGuideProgress('g1', { beat_id: 'b1', done: [], active: true });
    expect(sm.yjs.guidesMap.size + sm.yjs.guideProgressMap.size).toBe(2);
    sm._clearAllState({ clearYjs: true });
    expect(sm.guides.size + sm.guideProgress.size + sm.yjs.guidesMap.size + sm.yjs.guideProgressMap.size).toBe(0);
  });
});
