// A token without hit points (a door, a lamp) must not end up with NaN HP
// when damage or healing reaches it.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { applyDamageToTokens, applyHealing } from '../map/actions/combat.js';
import { VTT_EVENTS } from '../utils/constants.js';

function makeMr(tokens) {
  const tokenMap = new Map(tokens.map((t) => [t.id, t]));
  const state = {
    tokens: tokenMap,
    sendStateEvent: vi.fn().mockResolvedValue(undefined),
    updateToken: vi.fn(async (id, t) => { tokenMap.set(id, t); }),
  };
  return { state, selectedToken: null, render: vi.fn() };
}

function captureEvents(type) {
  const seen = [];
  const handler = (e) => seen.push(e.detail);
  window.addEventListener(type, handler);
  return { seen, stop: () => window.removeEventListener(type, handler) };
}

afterEach(() => vi.restoreAllMocks());

describe('damage and healing on a token without hit points', () => {
  it('leaves a token with no HP alone when damaged', async () => {
    const mr = makeMr([{ id: 'door', name: 'Door' }, { id: 'orc', name: 'Orc', hp_current: 10, hp_max: 10 }]);
    const { seen, stop } = captureEvents(VTT_EVENTS.DAMAGE);
    await applyDamageToTokens(mr, ['door', 'orc'], 4);
    stop();
    expect(mr.state.tokens.get('door')).toEqual({ id: 'door', name: 'Door' });
    expect(mr.state.tokens.get('orc').hp_current).toBe(6);
    expect(seen.map((d) => d.tokenId)).toEqual(['orc']);
  });

  it('leaves a token with no HP alone when healed', async () => {
    const mr = makeMr([{ id: 'door', name: 'Door' }]);
    await applyHealing(mr, 'door', 4);
    expect(mr.state.updateToken).not.toHaveBeenCalled();
  });

  it('heals without a cap when the token has current HP but no maximum', async () => {
    const mr = makeMr([{ id: 'npc', name: 'Npc', hp_current: 3 }]);
    await applyHealing(mr, 'npc', 4);
    expect(mr.state.tokens.get('npc').hp_current).toBe(7);
  });
});
