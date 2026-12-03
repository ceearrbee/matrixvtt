/**
 * Markdown export of a character or NPC that lacks D&D fields (a FATE
 * character, a wizard-made character with no skills) writes only what the
 * entity has: no throw, no "undefined".
 */
import { describe, it, expect } from 'vitest';
import { characterToMarkdown, npcToMarkdown } from '../ui/markdown-format.js';

const ui = {
  _getSystemAttrs: () => [{ key: 'careful', label: 'Careful', default: 0 }],
  state: { items: new Map() },
};

describe('markdown export of sparse entities', () => {
  it('exports a character with no skills, attributes or D&D stats', () => {
    const md = characterToMarkdown(ui, { name: 'Zird' }, 'chr_1');
    expect(md).toContain('## Zird');
    expect(md).not.toContain('undefined');
    expect(md).not.toContain('### Skills');
  });

  it('exports an NPC with no attributes or D&D stats', () => {
    const md = npcToMarkdown(ui, { name: 'Thug' }, 'npc_1');
    expect(md).toContain('## Thug');
    expect(md).not.toContain('undefined');
  });

  it('still writes the stats a D&D character has', () => {
    const md = characterToMarkdown(ui, {
      name: 'Ana', class_level: 'Fighter 3', species: 'Human',
      hp_current: 20, hp_max: 28, ac: 16, speed: 30, initiative_bonus: 2,
      attributes: { careful: 1 }, skills: { athletics: 5 },
    }, 'chr_2');
    expect(md).toContain('**Fighter 3** · **Human**');
    expect(md).toContain('- **HP:** 20/28');
    expect(md).toContain('- **AC:** 16');
    expect(md).toContain('- **Initiative:** +2');
    expect(md).toContain('- **athletics:** +5');
  });
});
