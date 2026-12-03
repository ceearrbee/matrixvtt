import { describe, it, expect } from 'vitest';
import { renderItemCardSections } from '../ui/item-card-sections.js';
import { renderSpellPreviewSections } from '../ui/spell-preview-sections.js';

const PAYLOAD = '"><img src=x onerror=alert(1)>';

const ITEM_FIELDS = [
  'id', 'name', 'type', 'rarity', 'description', 'damage', 'damage_type',
  'attack_bonus', 'quantity', 'weight',
];
const SPELL_FIELDS = [
  'id', 'name', 'level', 'school', 'casting_time', 'description', 'damage',
  'damage_type', 'save_ability', 'higher_level', 'range',
];

function hostile(fields) {
  return Object.fromEntries(fields.map((f) => [f, PAYLOAD]));
}

const ITEM_SECTIONS = [
  { kind: 'badge', field: 'rarity' },
  { kind: 'attack_line' },
  { kind: 'description' },
  { kind: 'stat_row', stats: [{ label: 'W', field: 'weight' }] },
  { kind: 'attack_roll' },
  { kind: 'damage_roll' },
  { kind: 'use_consumable' },
];
const SPELL_SECTIONS = [
  { kind: 'spell_meta' },
  { kind: 'description' },
  { kind: 'cast_spell' },
  { kind: 'spell_damage_roll' },
  { kind: 'spell_save_roll' },
  { kind: 'higher_level' },
  { kind: 'stat_row', stats: [{ label: 'R', field: 'range' }] },
];

describe('section renderers escape network-authored fields', () => {
  for (const section of ITEM_SECTIONS) {
    it(`item ${section.kind} never emits a raw tag`, () => {
      const item = { ...hostile(ITEM_FIELDS), consumable: true };
      expect(renderItemCardSections(item, [section])).not.toMatch(/<img/i);
    });
  }

  for (const section of SPELL_SECTIONS) {
    it(`spell ${section.kind} never emits a raw tag`, () => {
      expect(renderSpellPreviewSections(hostile(SPELL_FIELDS), [section])).not.toMatch(/<img/i);
    });
  }

  it('a non-numeric attack bonus renders no attack line', () => {
    const html = renderItemCardSections({ attack_bonus: 'lots' }, [{ kind: 'attack_line' }]);
    expect(html).toBe('');
  });

  it('a numeric attack bonus keeps its sign', () => {
    const html = renderItemCardSections({ attack_bonus: 5 }, [{ kind: 'attack_roll' }]);
    expect(html).toContain('Attack +5');
  });
});
