import { describe, it, expect, vi } from 'vitest';
import { saveEntity } from '../ui/entity/_save.js';
import { createNPCFromTemplate } from '../ui/entity/placement.js';
import { EVENT_TYPES } from '../utils/constants.js';

function makeUi(updateNPC) {
  return {
    state: { npcs: new Map(), updateNPC, updateCharacter: vi.fn() },
    _log: vi.fn(),
    _toast: vi.fn(),
  };
}

const TEMPLATE = { name: 'Goblin', cr: '1/4', hp_max: 7, ac: 15, speed: 30, attributes: {}, actions: [] };

describe('a failed entity save is reported as a failure', () => {
  it('saveEntity says whether the write landed', async () => {
    expectConsoleError('[ErrorNotification]');
    expectConsoleError('[ErrorNotification] Original error');
    expect(await saveEntity(makeUi(vi.fn().mockResolvedValue()), EVENT_TYPES.NPC, 'n1', {})).toBe(true);
    expect(await saveEntity(makeUi(vi.fn().mockRejectedValue(new Error('denied'))), EVENT_TYPES.NPC, 'n1', {})).toBe(false);
  });

  it('creating an NPC from a template announces nothing when the save fails', async () => {
    expectConsoleError('[ErrorNotification]');
    expectConsoleError('[ErrorNotification] Original error');
    const ui = makeUi(vi.fn().mockRejectedValue(new Error('denied')));
    await createNPCFromTemplate(ui, TEMPLATE);
    expect(ui._log).not.toHaveBeenCalled();
    expect(ui._toast).not.toHaveBeenCalledWith(expect.stringContaining('Created NPC'), 'success');
  });

  it('creating an NPC from a template announces a successful save', async () => {
    const ui = makeUi(vi.fn().mockResolvedValue());
    await createNPCFromTemplate(ui, TEMPLATE);
    expect(ui._toast).toHaveBeenCalledWith('Created NPC: Goblin', 'success');
  });
});
