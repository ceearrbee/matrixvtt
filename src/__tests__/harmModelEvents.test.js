/**
 * Stress, wound and off-hp pool harm raise the same damage and heal events
 * as hit points, so chat, the float and the log hear about them. The events
 * carry what landed and no hit points.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { applyDamage, applyHealing } from '../map/actions/combat.js';
import { handleDamage, handleHeal } from '../ui/state-updater.js';
import { VTT_EVENTS } from '../utils/constants.js';
import risus from '../content/rulesets/risus.json';
import opend6 from '../content/rulesets/opend6.json';
import savage from '../content/rulesets/savage-worlds.json';

vi.mock('../ui/notifications.js', () => ({ toast: vi.fn() }));

function makeMr(systemConfig, npc, token = {}) {
  return /** @type {any} */ ({
    state: {
      settings: { systemConfig },
      tokens: new Map([['t1', { id: 't1', name: 'Orc', sheet_id: 'npc-1', ...token }]]),
      characters: new Map(),
      npcs: new Map([['npc-1', { id: 'npc-1', name: 'Orc', ...npc }]]),
      updateToken: vi.fn().mockResolvedValue(undefined),
      updateNPC: vi.fn().mockResolvedValue(undefined),
      updateCharacter: vi.fn().mockResolvedValue(undefined),
      sendRoomEvent: vi.fn().mockResolvedValue(undefined),
      widgetManager: { userId: '@gm:s' },
    },
  });
}

describe('harm other than hit points raises the damage and heal events', () => {
  const heard = [];
  const listen = (e) => heard.push({ type: e.type, ...e.detail });
  beforeEach(() => {
    heard.length = 0;
    window.addEventListener(VTT_EVENTS.DAMAGE, listen);
    window.addEventListener(VTT_EVENTS.HEAL, listen);
  });
  afterEach(() => {
    window.removeEventListener(VTT_EVENTS.DAMAGE, listen);
    window.removeEventListener(VTT_EVENTS.HEAL, listen);
  });

  it('stress damage names the boxes that landed, with the attack it came from', async () => {
    const mr = makeMr(risus, { stress: { 'Dice lost': Array(6).fill(false) } });
    await applyDamage(mr, 't1', 3, { action_id: 'a1', actor_token_id: 't0' });
    expect(heard).toHaveLength(1);
    expect(heard[0]).toMatchObject({
      type: VTT_EVENTS.DAMAGE, tokenId: 't1', tokenName: 'Orc', damage: 3, action: { action_id: 'a1' },
    });
    expect(heard[0].newHp).toBeUndefined();
    expect(heard[0].maxHp).toBeUndefined();
  });

  it('stress healing raises the heal event', async () => {
    const mr = makeMr(risus, { stress: { 'Dice lost': [true, true, false, false, false, false] } });
    await applyHealing(mr, 't1', 1);
    expect(heard).toMatchObject([{ type: VTT_EVENTS.HEAL, tokenId: 't1', heal: 1 }]);
  });

  it('a pool kept off hp_current raises the event', async () => {
    const mr = makeMr(opend6, { body_points_current: 6, body_points_max: 9 });
    await applyDamage(mr, 't1', 4);
    expect(heard).toMatchObject([{ type: VTT_EVENTS.DAMAGE, damage: 4 }]);
  });

  it('wounds raise the event with the wounds taken', async () => {
    const mr = makeMr(savage, { toughness: 5, wounds: 0, wounds_max: 3 });
    await applyDamage(mr, 't1', 9);
    expect(heard).toMatchObject([{ type: VTT_EVENTS.DAMAGE, damage: 1 }]);
  });

  it('raises nothing when nothing landed', async () => {
    const mr = makeMr(opend6, { body_points_current: 0, body_points_max: 9 });
    await applyDamage(mr, 't1', 4);
    const full = makeMr(risus, { stress: { 'Dice lost': Array(6).fill(false) } });
    await applyHealing(full, 't1', 2);
    expect(heard).toEqual([]);
  });

  it('raises nothing when the write failed', async () => {
    const mr = makeMr(opend6, { body_points_current: 6, body_points_max: 9 });
    mr.state.updateToken.mockRejectedValue(new Error('offline'));
    await applyDamage(mr, 't1', 4);
    expect(heard).toEqual([]);
  });
});

describe('the damage and heal handlers without hit points', () => {
  const makeUi = () => ({
    state: { recordDamage: vi.fn(), tokens: new Map() },
    _log: vi.fn(),
    chat: { announceDamage: vi.fn(async () => true), announceHeal: vi.fn(async () => true) },
  });

  it('say the damage without a 0/0 HP fraction', async () => {
    const ui = makeUi();
    await handleDamage(ui, { detail: { tokenId: 't1', tokenName: 'Orc', damage: 3 } });
    expect(ui.chat.announceDamage).toHaveBeenCalledWith('Orc', 3, null, null, expect.objectContaining({ showHp: false }));
  });

  it('log the damage locally without a 0/0 HP fraction when chat is off', async () => {
    const ui = { ...makeUi(), chat: null };
    await handleDamage(ui, { detail: { tokenId: 't1', tokenName: 'Orc', damage: 3 } });
    expect(ui._log.mock.calls[0][1]).toContain('takes <b>3</b> damage');
    expect(ui._log.mock.calls[0][1]).not.toContain('HP');
  });

  it('say the heal without a fraction too', async () => {
    const ui = makeUi();
    await handleHeal(ui, { detail: { tokenId: 't1', tokenName: 'Orc', heal: 2 } });
    expect(ui.chat.announceHeal).toHaveBeenCalledWith('Orc', 2, null, null, expect.objectContaining({ showHp: false }));
  });
});
