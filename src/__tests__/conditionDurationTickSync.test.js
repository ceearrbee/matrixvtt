import { describe, it, expect, vi } from 'vitest';
import * as Y from 'yjs';
import { nextTurn } from '../ui/combat/turn-flow.js';
import { tickConditionDurations } from '../map/actions/combat.js';

function linkedDocs() {
  const a = new Y.Doc();
  const b = new Y.Doc();
  a.on('update', (u, origin) => { if (origin !== 'remote') Y.applyUpdate(b, u, 'remote'); });
  b.on('update', (u, origin) => { if (origin !== 'remote') Y.applyUpdate(a, u, 'remote'); });
  return { a, b };
}

function makeUi(doc) {
  const tokens = doc.getMap('tokens');
  return {
    _toast: vi.fn(),
    _isMyCombatTurn: () => true,
    chat: null,
    state: {
      isGM: () => true,
      settings: {},
      tokens,
      initiative: {
        active: true, round: 1, current_index: 0,
        order: [{ token_id: 't1', name: 'Orc' }, { token_id: 't2', name: 'Elf' }],
      },
      updateToken: vi.fn(async (id, tok) => { tokens.set(id, tok); }),
      updateInitiative: vi.fn(async () => {}),
    },
  };
}

describe('a condition duration tick that expires nothing', () => {
  it('reaches peers and survives a reload', async () => {
    const { a, b } = linkedDocs();
    a.getMap('tokens').set('t1', {
      id: 't1', conditions: ['stunned'],
      condition_durations: { stunned: { duration_rounds: 3 } },
    });
    const ui = makeUi(a);
    await nextTurn(ui);

    expect(ui.state.tokens.get('t1').condition_durations.stunned.duration_rounds).toBe(2);
    expect(b.getMap('tokens').get('t1').condition_durations.stunned.duration_rounds).toBe(2);

    const reloaded = new Y.Doc();
    Y.applyUpdate(reloaded, Y.encodeStateAsUpdate(a));
    expect(reloaded.getMap('tokens').get('t1').condition_durations.stunned.duration_rounds).toBe(2);
  });

  it('is not written when the token has no durations', async () => {
    const { a } = linkedDocs();
    a.getMap('tokens').set('t1', { id: 't1', conditions: ['prone'] });
    const ui = makeUi(a);
    await nextTurn(ui);
    expect(ui.state.updateToken).not.toHaveBeenCalled();
  });
});

describe('tickConditionDurations', () => {
  it('leaves the token it was given untouched', () => {
    const token = Object.freeze({
      conditions: Object.freeze(['stunned']),
      condition_durations: Object.freeze({ stunned: Object.freeze({ duration_rounds: 1 }) }),
    });
    const { token: next, expired } = tickConditionDurations(token);
    expect(expired).toEqual(['stunned']);
    expect(next.conditions).toEqual([]);
    expect(token.condition_durations.stunned.duration_rounds).toBe(1);
  });

  it('tolerates durations on a token whose conditions are undefined', () => {
    const { token: next, expired } = tickConditionDurations({
      condition_durations: { stunned: { duration_rounds: 1 } },
    });
    expect(expired).toEqual(['stunned']);
    expect(next.conditions).toEqual([]);
  });
});
