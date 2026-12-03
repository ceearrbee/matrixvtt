// The dice result line shows a negative modifier as "- 2", a positive one
// as "+ 2", and nothing for zero or a missing modifier.
import { describe, it, expect } from 'vitest';
import { updateDiceResult } from '../ui/state-updater.js';

function render(modifiers) {
  const ui = {};
  updateDiceResult(ui, { expression: '1d20', results: [12], modifiers, total: 12 + (modifiers ?? 0) });
  return ui._latestDiceResult.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
}

describe('updateDiceResult modifier', () => {
  it('shows a negative modifier with a minus sign', () => {
    expect(render(-2)).toContain('12 - 2 = 10');
    expect(render(-2)).not.toContain('+ -2');
  });

  it('shows a positive modifier with a plus sign', () => {
    expect(render(3)).toContain('12 + 3 = 15');
  });

  it('shows no modifier for zero or a missing value', () => {
    expect(render(0)).toContain('12 = 12');
    expect(render(undefined)).toContain('12 = 12');
  });
});
