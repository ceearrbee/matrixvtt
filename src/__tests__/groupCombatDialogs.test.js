import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent } from '@testing-library/preact';
import { showGroupDamageDialog, showGroupConditionDialog } from '../map/actions/group-combat.js';
import { showDamageDialog } from '../map/actions/combat.js';

const CONDITIONS = [{ key: 'prone', label: 'Prone' }];

function makeMr(ids, { onUpdate } = {}) {
  const tokens = new Map(ids.map((id) => [id, {
    id, name: `Token ${id}`, hp_current: 10, hp_max: 20, conditions: id === 'b' ? ['prone'] : [],
  }]));
  const updateToken = vi.fn(async (id, next) => {
    onUpdate?.(id, tokens);
    if (!tokens.has(id)) throw new Error(`token ${id} is gone`);
    tokens.set(id, next);
  });
  return /** @type {any} */ ({
    selectedTokenIds: new Set(ids),
    state: {
      tokens, updateToken,
      characters: new Map(), npcs: new Map(), spells: new Map(),
      settings: { systemConfig: { conditions: CONDITIONS } },
      sendRoomEvent: vi.fn().mockResolvedValue(undefined),
      widgetManager: { userId: '@gm:s' },
    },
  });
}

async function settle() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

async function applyAmount(value) {
  fireEvent.input(document.getElementById('dmg-amount'), { target: { value } });
  document.getElementById('dmg-apply-btn').click();
  await settle();
}

async function clickButton(label) {
  /** @type {HTMLElement} */ (document.querySelector(`button[aria-label="${label}"]`)).click();
  await settle();
}

const hpOf = (mr) => [...mr.state.tokens.values()].map((t) => [t.id, t.hp_current]);

beforeEach(() => { document.body.innerHTML = ''; });

describe('group damage dialog', () => {
  it('is the single-token damage dialog, not a copy of it', () => {
    showDamageDialog(makeMr(['a']), 'a');
    const single = document.getElementById('dmg-apply-btn')?.textContent;
    document.body.innerHTML = '';
    showGroupDamageDialog(makeMr(['a', 'b']), 'damage');
    expect(document.getElementById('dmg-apply-btn')?.textContent).toBe(single);
    expect(document.querySelectorAll('#dmg-modal')).toHaveLength(1);
  });

  it('damages every selected token', async () => {
    const mr = makeMr(['a', 'b', 'c']);
    showGroupDamageDialog(mr, 'damage');
    await applyAmount('4');
    expect(hpOf(mr)).toEqual([['a', 6], ['b', 6], ['c', 6]]);
  });

  it('heals every selected token', async () => {
    const mr = makeMr(['a', 'b', 'c']);
    showGroupDamageDialog(mr, 'heal');
    await applyAmount('3');
    expect(hpOf(mr)).toEqual([['a', 13], ['b', 13], ['c', 13]]);
  });

  it('keeps damaging the rest when a token is deleted mid-loop', async () => {
    const mr = makeMr(['a', 'b', 'c'], {
      onUpdate: (id, tokens) => { if (id === 'a') tokens.delete('b'); },
    });
    showGroupDamageDialog(mr, 'damage');
    await applyAmount('4');
    expect(hpOf(mr)).toEqual([['a', 6], ['c', 6]]);
  });

  it('keeps damaging the rest when one write is refused', async () => {
    const mr = makeMr(['a', 'b', 'c'], {
      onUpdate: (id, tokens) => { if (id === 'b') tokens.delete('b'); },
    });
    showGroupDamageDialog(mr, 'damage');
    await applyAmount('4');
    expect(hpOf(mr)).toEqual([['a', 6], ['c', 6]]);
  });

  it('keeps healing the rest when a token is deleted mid-loop', async () => {
    const mr = makeMr(['a', 'b', 'c'], {
      onUpdate: (id, tokens) => { if (id === 'a') tokens.delete('b'); },
    });
    showGroupDamageDialog(mr, 'heal');
    await applyAmount('3');
    expect(hpOf(mr)).toEqual([['a', 13], ['c', 13]]);
  });

  it('refuses an amount that is not positive and writes nothing', async () => {
    const mr = makeMr(['a', 'b']);
    showGroupDamageDialog(mr, 'damage');
    await applyAmount('0');
    expect(mr.state.updateToken).not.toHaveBeenCalled();
    expect(document.getElementById('dmg-modal')).not.toBeNull();
  });
});

describe('group condition dialog', () => {
  it('adds the condition to every selected token that lacks it', async () => {
    const mr = makeMr(['a', 'b', 'c']);
    showGroupConditionDialog(mr);
    await clickButton('Add Prone to all selected tokens');
    for (const t of mr.state.tokens.values()) expect(t.conditions).toEqual(['prone']);
  });

  it('clears the condition from every selected token', async () => {
    const mr = makeMr(['a', 'b', 'c']);
    mr.state.tokens.forEach((t) => { t.conditions = ['prone']; });
    showGroupConditionDialog(mr);
    await clickButton('Clear Prone from all selected tokens');
    for (const t of mr.state.tokens.values()) expect(t.conditions).toEqual([]);
  });

  it('keeps going when a token is deleted mid-loop', async () => {
    const mr = makeMr(['a', 'c', 'd'], {
      onUpdate: (id, tokens) => { if (id === 'a') tokens.delete('c'); },
    });
    showGroupConditionDialog(mr);
    await clickButton('Add Prone to all selected tokens');
    expect([...mr.state.tokens.values()].map((t) => [t.id, t.conditions]))
      .toEqual([['a', ['prone']], ['d', ['prone']]]);
  });
});
