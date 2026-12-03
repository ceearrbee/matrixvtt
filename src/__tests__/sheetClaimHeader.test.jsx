/**
 * Claiming sits in the sheet header, where the character's name is, not
 * under the notes and token history. The GM's "Assign to player" picker
 * is authoring work, so it shows for a GM and nobody else.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/preact';
import { h } from 'preact';
import { CharacterSheet } from '../ui/CharacterSheet.jsx';

function mkUi({ isGM = false, character = {} } = {}) {
  const char = {
    id: 'chr-1', type: 'pc', name: 'Aria', class_level: 'Wizard 5', species: 'Gnome',
    hp_current: 20, hp_max: 30, claimed_by_user_id: null, player_user_id: null, ...character,
  };
  return /** @type {any} */ ({
    state: {
      isGM: () => isGM,
      canEditEntity: () => false,
      getCurrentCharacter: () => char,
      getCurrentCharacterId: () => char.id,
      hasTokenForSheet: () => false,
      characters: new Map([[char.id, char]]),
      tokens: new Map(), items: new Map(), spells: new Map(),
      roomMembers: [{ userId: '@bob:s', displayname: 'Bob' }],
      settings: { systemConfig: { attributes: [] } },
    },
    widgetManager: { userId: '@me:s' },
    claimCharacter: vi.fn(),
    assignCharacterOwner: vi.fn(),
  });
}

afterEach(() => {
  cleanup();
});

describe('Claim this character', () => {
  it('sits in the sheet header', () => {
    const { container } = render(h(CharacterSheet, { ui: mkUi() }));
    const claim = container.querySelector('[aria-label="Claim this character"]');
    expect(claim.closest('.entity-header')).not.toBeNull();
    expect(claim.textContent).toContain('Claim');
  });

  it('is gone from the bottom of the sheet', () => {
    const { container } = render(h(CharacterSheet, { ui: mkUi() }));
    expect(container.querySelectorAll('[aria-label="Claim this character"]')).toHaveLength(1);
  });

  it('claims through ui.claimCharacter', () => {
    const ui = mkUi();
    const { container } = render(h(CharacterSheet, { ui }));
    /** @type {HTMLElement} */ (container.querySelector('[aria-label="Claim this character"]')).click();
    expect(ui.claimCharacter).toHaveBeenCalledWith('chr-1');
  });

  it('is hidden from the GM, who assigns characters from the roster', () => {
    const { container } = render(h(CharacterSheet, { ui: mkUi({ isGM: true }) }));
    expect(container.querySelector('[aria-label="Claim this character"]')).toBeNull();
  });

  it('does not show on a character someone owns', () => {
    const ui = mkUi({ character: { claimed_by_user_id: '@other:s' } });
    const { container } = render(h(CharacterSheet, { ui }));
    expect(container.querySelector('[aria-label="Claim this character"]')).toBeNull();
  });
});

describe('Assign to player', () => {
  it('shows for a GM with no mode switch', () => {
    const { container } = render(h(CharacterSheet, { ui: mkUi({ isGM: true }) }));
    expect(container.querySelector('[data-pc-owner="chr-1"]')).not.toBeNull();
  });

  it('never shows for a player', () => {
    const { container } = render(h(CharacterSheet, { ui: mkUi({ isGM: false }) }));
    expect(container.querySelector('[data-pc-owner]')).toBeNull();
  });
});
