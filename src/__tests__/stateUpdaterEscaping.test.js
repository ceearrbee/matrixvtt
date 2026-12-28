import { describe, it, expect, vi } from 'vitest';
import { handleDiceRollResult, handleDamage, handleHeal } from '../ui/state-updater.js';

describe('State Updater Numeric & HTML Neutralization', () => {
  it('handleDiceRollResult neutralizes HTML injection in total', async () => {
    const ui = {
      updateDiceResult: vi.fn(),
      _log: vi.fn(),
    };
    await handleDiceRollResult(ui, {
      detail: {
        expression: '1d20',
        total: '<script>alert("xss")</script>',
        visibility: 'self',
      },
    });
    expect(ui._log).toHaveBeenCalled();
    const html = ui._log.mock.calls[0][1];
    expect(html).toContain('<b>0</b>');
    expect(html).not.toContain('<script>');
  });

  it('handleDamage neutralizes non-numeric and script injections in damage, newHp, maxHp', async () => {
    const ui = {
      state: { recordDamage: vi.fn() },
      _log: vi.fn(),
    };
    await handleDamage(ui, {
      detail: {
        tokenId: 't1',
        tokenName: 'Hero',
        damage: '<img src=x onerror=1>',
        newHp: 'NaN',
        maxHp: '20<script>',
      },
    });
    expect(ui._log).toHaveBeenCalled();
    const html = ui._log.mock.calls[0][1];
    expect(html).toContain('takes <b>0</b> damage');
    expect(html).toContain('0/0 HP');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<script');
    expect(ui.state.recordDamage).toHaveBeenCalledWith(expect.objectContaining({ delta: -0 }));
  });

  it('handleHeal neutralizes non-numeric and script injections in heal, newHp, maxHp', async () => {
    const ui = {
      state: { recordDamage: vi.fn() },
      _log: vi.fn(),
    };
    await handleHeal(ui, {
      detail: {
        tokenId: 't1',
        tokenName: 'Hero',
        heal: 'not_a_number',
        newHp: '15',
        maxHp: '25',
      },
    });
    expect(ui._log).toHaveBeenCalled();
    const html = ui._log.mock.calls[0][1];
    expect(html).toContain('regains <b>0</b>');
    expect(html).toContain('15/25 HP');
    expect(ui.state.recordDamage).toHaveBeenCalledWith(expect.objectContaining({ delta: 0 }));
  });
});
