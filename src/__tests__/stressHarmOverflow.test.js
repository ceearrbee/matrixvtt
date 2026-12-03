import { describe, it, expect, vi, beforeEach } from 'vitest';
import { applyDamage } from '../map/actions/combat.js';
import { EVENT_TYPES } from '../utils/constants.js';
import { toast } from '../ui/notifications.js';

vi.mock('../ui/notifications.js', () => ({ toast: vi.fn() }));

function makeMr(boxes, stress) {
  return /** @type {any} */ ({
    state: {
      settings: { systemConfig: { harm_model: { type: 'stress', boxes } } },
      tokens: new Map([['t1', { id: 't1', name: 'Big Baddie', sheet_id: 'npc-1' }]]),
      characters: new Map(),
      npcs: new Map([['npc-1', { id: 'npc-1', name: 'Big Baddie', stress }]]),
      updateToken: vi.fn().mockResolvedValue(undefined),
      updateNPC: vi.fn().mockResolvedValue(undefined),
      updateCharacter: vi.fn().mockResolvedValue(undefined),
      sendRoomEvent: vi.fn().mockResolvedValue(undefined),
      widgetManager: { userId: '@gm:s' },
    },
  });
}

const damageAudits = (mr) => mr.state.sendRoomEvent.mock.calls
  .filter(([type]) => type === EVENT_TYPES.DAMAGE_EVENT)
  .map(([, content]) => content);

beforeEach(() => vi.mocked(toast).mockClear());

describe('a graduated stress hit no box can absorb', () => {
  it('broadcasts no damage audit and writes nothing', async () => {
    const mr = makeMr([1, 2], [false, false]);
    await applyDamage(mr, 't1', 4);
    expect(damageAudits(mr)).toEqual([]);
    expect(mr.state.updateNPC).not.toHaveBeenCalled();
    expect(mr.state.updateToken).not.toHaveBeenCalled();
  });

  it('tells the GM the hit was not absorbed', async () => {
    const mr = makeMr([1, 2], [false, false]);
    await applyDamage(mr, 't1', 4);
    expect(toast).toHaveBeenCalledWith(null, expect.stringContaining('Big Baddie'), 'warn');
  });

  it('audits the whole hit when a box absorbs it', async () => {
    const mr = makeMr([1, 2], [false, false]);
    await applyDamage(mr, 't1', 2);
    expect(damageAudits(mr)).toEqual([expect.objectContaining({ delta: -2 })]);
    expect(toast).not.toHaveBeenCalled();
  });
});

describe('a uniform stress hit bigger than the free boxes', () => {
  it('audits only the boxes that were ticked', async () => {
    const mr = makeMr([1, 1, 1], [true, false, false]);
    await applyDamage(mr, 't1', 5);
    expect(damageAudits(mr)).toEqual([expect.objectContaining({ delta: -2 })]);
  });

  it('tells the GM how much of the hit did not land', async () => {
    const mr = makeMr([1, 1, 1], [true, false, false]);
    await applyDamage(mr, 't1', 5);
    expect(toast).toHaveBeenCalledWith(null, expect.stringContaining('3'), 'warn');
  });

  it('broadcasts nothing when the track is already full', async () => {
    const mr = makeMr([1, 1], [true, true]);
    await applyDamage(mr, 't1', 1);
    expect(damageAudits(mr)).toEqual([]);
    expect(mr.state.updateToken).not.toHaveBeenCalled();
  });
});
