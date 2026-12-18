/**
 * A condition with a level (5e exhaustion) takes its level in the
 * condition dialog, and the token badge shows it.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent } from '@testing-library/preact';
import { showConditionDialog, addCondition } from '../map/actions/combat.js';
import { conditionBadge } from '../state/rulesets.js';
import dnd5e from '../content/rulesets/dnd5e.json';

function makeMr(extra = {}) {
  const token = { id: 't1', name: 'Aria', conditions: [], ...extra };
  const updateToken = vi.fn().mockResolvedValue(true);
  return /** @type {any} */ ({
    updateToken,
    state: { tokens: new Map([['t1', token]]), updateToken, settings: { systemConfig: dnd5e } },
  });
}
const tick = (key) => fireEvent.click(document.querySelector(`.cond-check[value="${key}"]`));
const level = () => /** @type {HTMLInputElement} */ (document.querySelector('[aria-label="Exhaustion level"]'));
const save = async () => {
  /** @type {HTMLElement} */ (document.getElementById('cond-apply-btn')).click();
  await Promise.resolve();
  await Promise.resolve();
};
const saved = (mr) => mr.updateToken.mock.calls[0][1];

beforeEach(() => { document.body.innerHTML = ''; });

describe('exhaustion level', () => {
  it('is set in the dialog and shown on the badge', async () => {
    const mr = makeMr();
    showConditionDialog(mr, 't1');
    expect(level()).toBeNull();
    tick('exhaustion');
    expect(level().value).toBe('1');
    expect(level().max).toBe('6');
    fireEvent.input(level(), { target: { value: '3' } });
    await save();

    expect(saved(mr).exhaustion_level).toBe(3);
    expect(conditionBadge(dnd5e, saved(mr), 'exhaustion')).toBe('E3');
  });

  it('prefills the current level and keeps it inside the ruleset limits', async () => {
    const mr = makeMr({ conditions: ['exhaustion'], exhaustion_level: 2 });
    showConditionDialog(mr, 't1');
    expect(level().value).toBe('2');
    fireEvent.input(level(), { target: { value: '9' } });
    await save();
    expect(saved(mr).exhaustion_level).toBe(6);
  });

  it('starts again at 1 when the condition returns', async () => {
    const mr = makeMr({ exhaustion_level: 4 });
    await addCondition(mr, 't1', 'exhaustion');
    expect(saved(mr).exhaustion_level).toBe(1);

    const again = makeMr({ exhaustion_level: 4 });
    showConditionDialog(again, 't1');
    tick('exhaustion');
    expect(level().value).toBe('1');
  });

  it('saves a level number for a condition that has no maximum', async () => {
    const mr = makeMr();
    mr.state.settings.systemConfig = {
      conditions: [{ key: 'bleeding', label: 'Bleeding', abbr: 'Bl', level_field: 'bleeding_level' }],
    };
    showConditionDialog(mr, 't1');
    tick('bleeding');
    fireEvent.input(/** @type {HTMLInputElement} */ (document.querySelector('[aria-label="Bleeding level"]')), { target: { value: '12' } });
    await save();
    expect(saved(mr).bleeding_level).toBe(12);
  });

  it('leaves a condition without levels on its abbreviation', () => {
    expect(conditionBadge(dnd5e, { exhaustion_level: 3 }, 'prone')).toBe('Pr');
    expect(conditionBadge(dnd5e, {}, 'exhaustion')).toBe('Ex');
  });
});
