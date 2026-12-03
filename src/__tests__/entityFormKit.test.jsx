/**
 * The character/NPC form on the shared kit: titled sections, plain-word
 * labels, visible labels on action rows, and the kit footer.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen } from '@testing-library/preact';
import { showEntityForm } from '../ui/EntityForm.jsx';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { ENTITY_TYPES } from '../utils/constants.js';
import dnd5e from '../content/rulesets/dnd5e.json';

function makeUi(npc = null) {
  return /** @type {any} */ ({
    state: {
      isGM: () => true,
      settings: { systemConfig: dnd5e },
      characters: new Map(),
      npcs: new Map(npc ? [[npc.id, npc]] : []),
    },
    widgetManager: { userId: '@gm:s' },
    _toast: vi.fn(),
  });
}

const legends = () => [...document.querySelectorAll('#entity-form legend.form-section__title')].map((l) => l.textContent);
const summaries = () => [...document.querySelectorAll('#entity-form details.form-section--advanced > summary')].map((s) => s.textContent);

beforeEach(() => { document.body.innerHTML = ''; });
afterEach(() => closeAllOpenModals());

describe('entity form on the kit', () => {
  it('groups an NPC into titled sections with monster details collapsed', () => {
    showEntityForm(makeUi(), ENTITY_TYPES.NPC);
    expect(legends()).toEqual(['Entity type', 'Basics', 'Stats', 'Actions']);
    expect(summaries()).toEqual(['Monster details']);
  });

  it('spells out challenge rating', () => {
    showEntityForm(makeUi(), ENTITY_TYPES.NPC);
    expect(screen.getByLabelText(/challenge rating/i).id).toBe('entity-cr');
  });

  it('gives every action input a visible label', () => {
    showEntityForm(makeUi(), ENTITY_TYPES.NPC);
    const row = document.querySelector('#entity-actions-list fieldset');
    for (const input of row.querySelectorAll('input')) {
      expect(input.hasAttribute('aria-label')).toBe(false);
      expect(row.querySelector(`label[for="${input.id}"]`)).toBeTruthy();
    }
  });

  it('uses the kit footer with plain verbs', () => {
    showEntityForm(makeUi(), ENTITY_TYPES.NPC);
    const labels = [...document.querySelectorAll('#entity-form .form-footer button')].map((b) => b.textContent);
    expect(labels).toEqual(['Cancel', 'Add NPC']);
  });

  it('says Save when editing', () => {
    const npc = { id: 'n1', name: 'Orc', hp_max: 15, ac: 13, actions: [] };
    showEntityForm(makeUi(npc), ENTITY_TYPES.NPC, 'n1');
    const submit = document.querySelector('#entity-form .form-footer button[type="submit"]');
    expect(submit.textContent).toBe('Save NPC');
  });

  it('keeps entity-submit-btn on the submit button for e2e specs', () => {
    showEntityForm(makeUi(), ENTITY_TYPES.PC);
    const submit = document.querySelector('#entity-form .form-footer button[type="submit"]');
    expect(submit.id).toBe('entity-submit-btn');
  });
});
