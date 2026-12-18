/**
 * The map Damage/Heal actions follow the ruleset's harm model. Stress
 * systems (Risus, FATE) tick boxes on the linked sheet and mirror the
 * track onto the token so the pip overlay updates; hp-pool systems
 * keep the existing hp_current math. Risus's all-1-capacity boxes take
 * N damage as N separate ticks ("lose three dice"); FATE's graduated
 * boxes keep the engine's capacity-fit semantics.
 */
import { describe, it, expect, vi } from 'vitest';
import { applyDamage, applyDamageToTokens, applyHealing } from '../map/actions/combat.js';
import { EVENT_TYPES } from '../utils/constants.js';
import { toast } from '../ui/notifications.js';
import risus from '../content/rulesets/risus.json';
import dnd5e from '../content/rulesets/dnd5e.json';
import fate from '../content/rulesets/fate.json';
import opend6 from '../content/rulesets/opend6.json';
import pbta from '../content/rulesets/pbta.json';

vi.mock('../ui/notifications.js', () => ({ toast: vi.fn() }));

function makeMr(systemConfig, { npc, token } = {}) {
  const theNpc = npc ?? { id: 'npc-1', name: 'Big Baddie', stress: { 'Dice lost': [false, false, false, false, false, false] } };
  const theToken = token ?? { id: 't1', name: 'Big Baddie', sheet_id: 'npc-1' };
  return /** @type {any} */ ({
    state: {
      settings: { systemConfig },
      tokens: new Map([['t1', theToken]]),
      characters: new Map(),
      npcs: new Map([['npc-1', theNpc]]),
      updateToken: vi.fn().mockResolvedValue(undefined),
      updateNPC: vi.fn().mockResolvedValue(undefined),
      updateCharacter: vi.fn().mockResolvedValue(undefined),
      sendRoomEvent: vi.fn().mockResolvedValue(undefined),
      widgetManager: { userId: '@gm:s' },
    },
  });
}

describe('applyDamage under a stress harm model (Risus)', () => {
  const lost = (boxes) => ({ 'Dice lost': boxes });

  it('ticks one die lost on the sheet and mirrors it onto the token', async () => {
    const mr = makeMr(risus);
    await applyDamage(mr, 't1', 1);
    const npc = mr.state.updateNPC.mock.calls[0][1];
    expect(npc.stress).toEqual(lost([true, false, false, false, false, false]));
    const token = mr.state.updateToken.mock.calls[0][1];
    expect(token.stress).toEqual([true, false, false, false, false, false]);
    expect(token.hp_current).toBeUndefined();
  });

  it('inappropriate-cliché damage of 3 ticks three boxes', async () => {
    const mr = makeMr(risus);
    await applyDamage(mr, 't1', 3);
    const npc = mr.state.updateNPC.mock.calls[0][1];
    expect(npc.stress['Dice lost'].filter(Boolean)).toHaveLength(3);
  });

  it('healing clears ticked boxes', async () => {
    const mr = makeMr(risus, {
      npc: { id: 'npc-1', name: 'Big Baddie', stress: lost([true, true, true, false, false, false]) },
    });
    await applyHealing(mr, 't1', 2);
    const npc = mr.state.updateNPC.mock.calls[0][1];
    expect(npc.stress['Dice lost'].filter(Boolean)).toHaveLength(1);
  });
});

describe('a failed write is not a landing', () => {
  it('reports false for a stress hit or heal whose token write failed', async () => {
    const mr = makeMr(risus, { npc: { id: 'npc-1', name: 'Big Baddie', stress: { 'Dice lost': [true, false, false, false, false, false] } } });
    mr.state.updateToken.mockRejectedValue(new Error('offline'));
    expect(await applyDamage(mr, 't1', 1)).toBe(false);
    expect(await applyHealing(mr, 't1', 1)).toBe(false);
  });

  it('reports true when the write went through', async () => {
    const mr = makeMr(risus);
    expect(await applyDamage(mr, 't1', 1)).toBe(true);
  });
});

describe('applyDamage under named stress tracks (Fate, Risus sheets)', () => {
  const fateSheet = (physical = [false, false, false]) => ({
    id: 'npc-1', name: 'Thug', stress: { Physical: physical, Mental: [false, false, false] },
  });

  it('ticks the Physical track, keeps Mental, and mirrors an array onto the token', async () => {
    const mr = makeMr(fate, { npc: fateSheet() });
    await applyDamage(mr, 't1', 2);
    expect(mr.state.updateNPC.mock.calls[0][1].stress).toEqual({
      Physical: [false, true, false], Mental: [false, false, false],
    });
    expect(mr.state.updateToken.mock.calls[0][1].stress).toEqual([false, true, false]);
  });

  it('heals the Physical track the same way', async () => {
    const mr = makeMr(fate, { npc: fateSheet([true, true, false]) });
    await applyHealing(mr, 't1', 1);
    expect(mr.state.updateNPC.mock.calls[0][1].stress.Physical).toEqual([true, false, false]);
    expect(mr.state.updateToken.mock.calls[0][1].stress).toEqual([true, false, false]);
  });

  it('ticks Risus dice lost inside the Dice lost track', async () => {
    const mr = makeMr(risus, { npc: { id: 'npc-1', name: 'Rat', stress: { 'Dice lost': Array(6).fill(false) } } });
    await applyDamage(mr, 't1', 3);
    expect(mr.state.updateNPC.mock.calls[0][1].stress['Dice lost'].filter(Boolean)).toHaveLength(3);
    expect(mr.state.updateToken.mock.calls[0][1].stress.filter(Boolean)).toHaveLength(3);
  });

  it('moves a sheet that still keeps one flat array into the first named track', async () => {
    const mr = makeMr(fate, { npc: { id: 'npc-1', name: 'Thug', stress: [true, false, false] } });
    await applyDamage(mr, 't1', 2);
    expect(mr.state.updateNPC.mock.calls[0][1].stress).toEqual({ Physical: [true, true, false] });
    expect(mr.state.updateToken.mock.calls[0][1].stress).toEqual([true, true, false]);
  });

  it('moves a flat Risus sheet into Dice lost, healing included', async () => {
    const mr = makeMr(risus, { npc: { id: 'npc-1', name: 'Rat', stress: [true, true, false, false, false, false] } });
    await applyHealing(mr, 't1', 1);
    expect(mr.state.updateNPC.mock.calls[0][1].stress).toEqual({ 'Dice lost': [true, false, false, false, false, false] });
  });

  it('takes capacities from the named track, not from harm_model.boxes', async () => {
    const config = {
      harm_model: { type: 'stress', boxes: [1, 1, 1] },
      character_sheet: { sections: [
        { kind: 'box_track', field: 'stress', tracks: [{ name: 'Physical', capacities: [1, 2, 3] }] },
      ] },
    };
    const mr = makeMr(config, { npc: { id: 'npc-1', name: 'Thug', stress: { Physical: [false, false, false] } } });
    await applyDamage(mr, 't1', 3);
    expect(mr.state.updateNPC.mock.calls[0][1].stress.Physical).toEqual([false, false, true]);
  });
});

describe('applyDamage under an hp pool (d20)', () => {
  it('keeps the existing hp_current math', async () => {
    const mr = makeMr(dnd5e, {
      token: { id: 't1', name: 'Orc', hp_current: 10, hp_max: 15 },
    });
    expect(await applyDamage(mr, 't1', 4)).toBe(true);
    const token = mr.state.updateToken.mock.calls[0][1];
    expect(token.hp_current).toBe(6);
    expect(mr.state.updateNPC).not.toHaveBeenCalled();
  });

  it('says so, and reports no landing, for a token with no hp number', async () => {
    vi.mocked(toast).mockClear();
    const mr = makeMr(dnd5e, { token: { id: 't1', name: 'Door' } });
    expect(await applyDamage(mr, 't1', 4)).toBe(false);
    expect(mr.state.updateToken).not.toHaveBeenCalled();
    expect(vi.mocked(toast).mock.calls[0][1]).toBe('Damage did not apply to Door: no HP found.');
  });
});

describe.each([
  ['OpenD6', opend6, 'body_points_current', 'body_points_max', 'Body Points'],
  ['PbtA', pbta, 'harm_current', 'harm_max', 'Harm'],
])('damage and healing under a pool kept in another field (%s)', (_name, ruleset, current, max, label) => {
  const sheet = (extra = {}) => ({ id: 'npc-1', name: 'Orc', [current]: 6, [max]: 9, ...extra });
  const audits = (mr) => mr.state.sendRoomEvent.mock.calls
    .filter(([type]) => type === EVENT_TYPES.DAMAGE_EVENT).map(([, content]) => content);

  it('lowers the sheet field, mirrors it on the token and audits the change', async () => {
    const mr = makeMr(ruleset, { npc: sheet() });
    expect(await applyDamage(mr, 't1', 4)).toBe(true);
    expect(mr.state.updateNPC.mock.calls[0][1][current]).toBe(2);
    expect(mr.state.updateToken.mock.calls[0][1][current]).toBe(2);
    expect(mr.state.updateToken.mock.calls[0][1].hp_current).toBeUndefined();
    expect(audits(mr)).toMatchObject([{ target_id: 't1', delta: -4, kind: 'damage' }]);
  });

  it('mirrors the maximum on the token too, which the bar overlay needs', async () => {
    const mr = makeMr(ruleset, { npc: sheet() });
    await applyDamage(mr, 't1', 1);
    expect(mr.state.updateToken.mock.calls[0][1][max]).toBe(9);
    await applyHealing(mr, 't1', 1);
    expect(mr.state.updateToken.mock.calls[1][1][max]).toBe(9);
  });

  it('stops at 0 and audits only what was taken', async () => {
    const mr = makeMr(ruleset, { npc: sheet() });
    await applyDamage(mr, 't1', 20);
    expect(mr.state.updateNPC.mock.calls[0][1][current]).toBe(0);
    expect(audits(mr)[0].delta).toBe(-6);
  });

  it('heals up to the sheet maximum', async () => {
    const mr = makeMr(ruleset, { npc: sheet() });
    expect(await applyHealing(mr, 't1', 20)).toBe(true);
    expect(mr.state.updateNPC.mock.calls[0][1][current]).toBe(9);
    expect(audits(mr)).toMatchObject([{ delta: 3, kind: 'heal' }]);
  });

  it('applies to every token of a group', async () => {
    const mr = makeMr(ruleset, { npc: sheet() });
    mr.state.tokens.set('t2', { id: 't2', name: 'Orc 2', sheet_id: 'npc-2' });
    mr.state.npcs.set('npc-2', sheet({ id: 'npc-2' }));
    expect(await applyDamageToTokens(mr, ['t1', 't2'], 1)).toBe(true);
    expect(mr.state.updateNPC.mock.calls.map(([id, v]) => [id, v[current]])).toEqual([['npc-1', 5], ['npc-2', 5]]);
  });

  it('reports no landing and names the missing number for a token with no sheet', async () => {
    vi.mocked(toast).mockClear();
    const mr = makeMr(ruleset, { token: { id: 't1', name: 'Prop', hp_current: 9, hp_max: 9 } });
    expect(await applyDamage(mr, 't1', 4)).toBe(false);
    expect(mr.state.updateToken).not.toHaveBeenCalled();
    expect(vi.mocked(toast).mock.calls[0][1]).toBe(`Damage did not apply to Prop: no ${label} found.`);
    expect(await applyHealing(mr, 't1', 4)).toBe(false);
    expect(vi.mocked(toast).mock.calls[1][1]).toBe(`Healing did not apply to Prop: no ${label} found.`);
  });

  it('reports no landing for a group that includes such a token', async () => {
    const mr = makeMr(ruleset, { npc: sheet() });
    mr.state.tokens.set('t2', { id: 't2', name: 'Prop' });
    expect(await applyDamageToTokens(mr, ['t1', 't2'], 1)).toBe(false);
    expect(mr.state.updateNPC).toHaveBeenCalledTimes(1);
  });
});
