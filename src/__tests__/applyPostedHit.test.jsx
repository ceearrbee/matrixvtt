/** The GM applies a player's hit from its card in the story. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { LogResultCard } from '../ui/LogResultCard.jsx';
import { mergeActionCards } from '../ui/log-action-cards.js';

afterEach(cleanup);

const entry = (type, sender, over = {}) => ({
  kind: 'action',
  entry: { sender, ts: '10:05', live: true, action: { type, action_id: 'a1', actor_token_id: 'hero', target_token_id: 'orc', delta: -11, ...over } },
});
const HIT = entry('attack', '@p:m', { outcome: 'hit' });
const APPLIED = entry('damage', '@gm:m');
const cardOf = (items) => mergeActionCards(items).find((item) => item.kind === 'card');

function mount(card, { isGM = true, landed = true } = {}) {
  const ui = {
    widgetManager: { userId: isGM ? '@gm:m' : '@p:m' },
    state: { isGM: () => isGM, tokens: new Map([['orc', { id: 'orc', name: 'Orc' }]]) },
    mapRenderer: { applyDamage: vi.fn().mockResolvedValue(landed) },
  };
  const view = render(h(LogResultCard, { ui, card, text: { lead: 'x', detail: '' } }));
  return { ui, button: view.queryByRole('button') };
}

describe('the Apply button on a hit', () => {
  it('applies the damage that the card names, once, under the same action', () => {
    const { ui, button } = mount(cardOf([HIT]));
    expect(button.textContent).toBe('Apply 11 damage to Orc');
    fireEvent.click(button);
    fireEvent.click(button);
    expect(ui.mapRenderer.applyDamage).toHaveBeenCalledExactlyOnceWith('orc', 11, { action_id: 'a1', actor_token_id: 'hero' });
  });

  it('goes away once the damage is applied', () => {
    expect(mount(cardOf([APPLIED, HIT])).button).toBeNull();
  });

  it('goes away once the same damage was dealt by hand, for one hit only', () => {
    const hand = entry('damage', '@gm:m', { action_id: 'h1', actor_token_id: undefined });
    expect(mount(mergeActionCards([hand, HIT])[1]).button).toBeNull();
    const second = entry('attack', '@p:m', { action_id: 'a2', outcome: 'hit' });
    const cards = mergeActionCards([hand, second, HIT]).filter((item) => item.type === 'attack');
    expect(cards.map((c) => c.applied)).toEqual([false, true]);
  });

  it('stays when the damage by hand was another amount, another target or before the hit', () => {
    const hand = (over) => entry('damage', '@gm:m', { action_id: 'h1', ...over });
    expect(mergeActionCards([hand({ delta: -3 }), HIT])[1].applied).toBe(false);
    expect(mergeActionCards([hand({ target_token_id: 'elf' }), HIT])[1].applied).toBe(false);
    expect(mergeActionCards([HIT, hand()])[0].applied).toBe(false);
  });

  it('is not there for a player, on an old hit, or on the hit of the GM', () => {
    expect(mount(cardOf([HIT]), { isGM: false }).button).toBeNull();
    expect(mount(cardOf([{ ...HIT, entry: { ...HIT.entry, live: false } }])).button).toBeNull();
    expect(mount(cardOf([entry('attack', '@gm:m')])).button).toBeNull();
  });

  it('comes back when the damage did not land', async () => {
    const { button } = mount(cardOf([HIT]), { landed: false });
    fireEvent.click(button);
    await vi.waitFor(() => expect(button.disabled).toBe(false));
  });
});
