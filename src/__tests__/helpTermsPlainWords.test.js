/**
 * The speaking-mode, tone and dice help said "m.text", "colour" and
 * "lets the GM speak". Each entry now describes what the control does
 * in the words printed on it.
 */
import { describe, it, expect } from 'vitest';
import { HELP_TERMS } from '../ui/help-terms.js';

const text = (term) => `${HELP_TERMS[term].title} ${HELP_TERMS[term].short} ${HELP_TERMS[term].long}`;

describe('speaking mode help', () => {
  it('is titled with the pill names', () => {
    expect(HELP_TERMS.msgtype.title).toBe('Say, Describe and Out of character');
  });

  it('explains each pill and no protocol type', () => {
    const body = text('msgtype');
    for (const word of ['Say', 'Describe', 'Out of character']) expect(body).toContain(word);
    expect(body).not.toMatch(/m\.text|m\.emote|m\.notice|Matrix/);
  });
});

describe('tone help', () => {
  it('says a tone adds a bracketed name, not a colour', () => {
    const body = text('tone');
    expect(body).toContain('[Whispered]');
    expect(body).not.toMatch(/colou?r/i);
  });
});

describe('persona help', () => {
  it('has a player version that talks about their own characters', () => {
    expect(HELP_TERMS.personaPlayer.long).toMatch(/your characters|characters you own/);
    expect(HELP_TERMS.personaPlayer.long).not.toMatch(/\bthe GM\b/);
  });
});

describe('dice help terms', () => {
  it('registers dice, modifier, advantage and roll visibility', () => {
    for (const term of ['dice', 'modifier', 'advantage', 'rollVisibility']) {
      expect(HELP_TERMS, term).toHaveProperty(term);
    }
  });

  it('dice help shows the notation and the /roll form', () => {
    expect(text('dice')).toContain('1d20');
    expect(text('dice')).toContain('/roll 2d6+3');
  });

  it('roll visibility help names all four choices', () => {
    const body = text('rollVisibility');
    for (const choice of ['Everyone', 'GM only', 'private room', 'Only me']) expect(body).toContain(choice);
  });

  it('scene help calls them scenes', () => {
    expect(HELP_TERMS.scene.title).toBe('Scenes');
    expect(text('scene')).not.toMatch(/thread/i);
  });
});
