/**
 * The game system is chosen from a list of cards, each with the system's
 * name and one sentence about it, instead of a bare dropdown of names.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { h } from 'preact';
import { RulesetCards } from '../ui/RulesetCards.jsx';
import { getGameSystemPresets } from '../state/rulesets.js';

const presets = getGameSystemPresets();
const count = Object.keys(presets).length;

function renderCards(props = {}) {
  const onChange = vi.fn();
  const view = render(h(RulesetCards, {
    id: 'pick-system', presets, value: 'dnd5e', onChange, ...props,
  }));
  return { ...view, onChange };
}

describe('RulesetCards', () => {
  afterEach(cleanup);

  it('is a fieldset named Game system holding one native radio per ruleset', () => {
    const { container } = renderCards();
    const fieldset = container.querySelector('fieldset#pick-system');
    expect(fieldset).not.toBeNull();
    expect(fieldset.querySelector('legend').textContent).toContain('Game system');
    const radios = fieldset.querySelectorAll('input[type="radio"]');
    expect(radios.length).toBe(count);
    expect(new Set([...radios].map((r) => r.name))).toEqual(new Set(['pick-system']));
  });

  it('shows each ruleset name and summary on its card', () => {
    const { container } = renderCards();
    for (const [slug, preset] of Object.entries(presets)) {
      const card = container.querySelector(`#pick-system-${slug}`).closest('label');
      expect(card.textContent, slug).toContain(preset.meta.name);
      expect(card.textContent, slug).toContain(preset.meta.summary);
    }
  });

  it('checks only the current value', () => {
    const { container } = renderCards({ value: 'fate' });
    const checked = [...container.querySelectorAll('input[type="radio"]:checked')];
    expect(checked.map((r) => r.value)).toEqual(['fate']);
  });

  it('reports the slug of the card the player picks', () => {
    const { container, onChange } = renderCards();
    fireEvent.click(container.querySelector('#pick-system-gurps'));
    expect(onChange).toHaveBeenCalledWith('gurps');
  });

  it('says what the selected system ships, and that the choice can change', () => {
    const { container } = renderCards({ value: 'gurps' });
    expect(container.querySelector('#pick-system-note').textContent).toMatch(/bring your own/i);
    expect(container.textContent).toContain('You can change this later in Settings.');
  });

  it('renders a card for a ruleset with no summary or meta', () => {
    const { container } = renderCards({ presets: { custom: { name: 'House rules' } }, value: 'custom' });
    expect(container.querySelector('#pick-system-custom').closest('label').textContent).toContain('House rules');
  });

  it('puts extra legend content, such as a help icon, beside the legend text', () => {
    const { container } = renderCards({ legendExtra: h('span', { 'data-extra': '' }, '?') });
    expect(container.querySelector('legend [data-extra]')).not.toBeNull();
  });
});
