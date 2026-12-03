/**
 * The roster never dead-ends a player. "Create character" stays on the
 * list once characters exist, and a card for an unowned PC says it is
 * free and carries its own Claim button, so nobody has to open the sheet
 * and scroll to the bottom to find it.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/preact';
import { h } from 'preact';
import { EntityList } from '../ui/EntityList.jsx';
import { ENTITY_TYPES } from '../utils/constants.js';

function mkUi({ isGM = false, userId = '@me:s', characters = [], npcs = [] } = {}) {
  return /** @type {any} */ ({
    state: {
      isGM: () => isGM,
      characters: new Map(characters),
      npcs: new Map(npcs),
      canEditEntity: () => false,
    },
    widgetManager: { userId },
    selectCharacterById: vi.fn(),
    selectNPCById: vi.fn(),
    showEntityForm: vi.fn(),
    showCharacterWizard: vi.fn(),
    claimCharacter: vi.fn(),
  });
}

const free = ['c-free', { name: 'Bran', class_level: 'Wizard 2', species: 'Elf', hp_current: 9, hp_max: 9 }];
const mine = ['c-mine', { name: 'Aria', player_user_id: '@me:s', hp_current: 9, hp_max: 9 }];
const theirs = ['c-theirs', { name: 'Cato', claimed_by_user_id: '@other:s', hp_current: 9, hp_max: 9 }];

afterEach(cleanup);

describe('roster Create character', () => {
  it('stays on the list when characters exist', () => {
    const ui = mkUi({ characters: [mine, theirs] });
    const { container } = render(h(EntityList, { ui, type: ENTITY_TYPES.PC }));
    const create = container.querySelector('[data-character-wizard]');
    expect(create.textContent).toBe('Create character');
    create.click();
    expect(ui.showCharacterWizard).toHaveBeenCalledTimes(1);
    expect(ui.showEntityForm).not.toHaveBeenCalled();
  });

  it('is one button on a non-empty list, not the wizard plus a blank sheet', () => {
    const { container } = render(h(EntityList, { ui: mkUi({ characters: [mine] }), type: ENTITY_TYPES.PC }));
    expect(container.querySelectorAll('[data-character-wizard]')).toHaveLength(1);
    expect(container.querySelector('[data-create-character]')).toBeNull();
  });

  it('is absent from the NPC list', () => {
    const ui = mkUi({ isGM: true, npcs: [['n1', { name: 'Goblin' }]] });
    const { container } = render(h(EntityList, { ui, type: ENTITY_TYPES.NPC }));
    expect(container.querySelector('[data-character-wizard]')).toBeNull();
  });
});

describe('roster card for an unowned character', () => {
  it('says it is free to claim and offers Claim', () => {
    const ui = mkUi({ characters: [free] });
    const { container } = render(h(EntityList, { ui, type: ENTITY_TYPES.PC }));
    const card = container.querySelector('[data-character-card="c-free"]');
    expect(card.textContent).toContain('Free to claim');
    const claim = card.querySelector('button[aria-label="Claim Bran"]');
    expect(claim.textContent).toContain('Claim');
  });

  it('Claim runs the sheet action and does not select the card', () => {
    const ui = mkUi({ characters: [free] });
    const { container } = render(h(EntityList, { ui, type: ENTITY_TYPES.PC }));
    container.querySelector('button[aria-label="Claim Bran"]').click();
    expect(ui.claimCharacter).toHaveBeenCalledWith('c-free');
    expect(ui.selectCharacterById).not.toHaveBeenCalled();
  });

  it('shows no claim affordance on a character you or someone else owns', () => {
    const ui = mkUi({ characters: [mine, theirs] });
    const { container } = render(h(EntityList, { ui, type: ENTITY_TYPES.PC }));
    expect(container.textContent).not.toContain('Free to claim');
    expect(container.querySelector('button[aria-label^="Claim "]')).toBeNull();
  });

  it('hides "Free to claim" and Claim from the GM, who assigns characters instead', () => {
    const ui = mkUi({ isGM: true, characters: [free] });
    const { container } = render(h(EntityList, { ui, type: ENTITY_TYPES.PC }));
    expect(container.querySelector('[data-character-card="c-free"]')).not.toBeNull();
    expect(container.textContent).not.toContain('Free to claim');
    expect(container.querySelector('button[aria-label^="Claim "]')).toBeNull();
  });

  it('shows no claim affordance on NPC cards', () => {
    const ui = mkUi({ npcs: [['n1', { name: 'Goblin' }]] });
    const { container } = render(h(EntityList, { ui, type: ENTITY_TYPES.NPC }));
    expect(container.textContent).not.toContain('Free to claim');
    expect(container.querySelector('button[aria-label^="Claim "]')).toBeNull();
  });
});
