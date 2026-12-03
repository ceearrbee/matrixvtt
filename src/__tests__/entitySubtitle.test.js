import { describe, it, expect } from 'vitest';
import { entitySubtitle } from '../ui/EntityList.jsx';

describe('entitySubtitle', () => {
  it('joins the parts a character actually has', () => {
    expect(entitySubtitle({ class_level: 'Wizard 3', species: 'Half-elf' }, true)).toBe('Wizard 3 · Half-elf');
    expect(entitySubtitle({ species: 'Human' }, true)).toBe('Human');
  });

  it('prints CR only for an NPC that has one', () => {
    expect(entitySubtitle({ cr: '1/4', size_category: 'Small' }, false)).toBe('CR 1/4 · Small');
    expect(entitySubtitle({ aspects: ['Gruff'] }, false)).toBe('');
  });
});
