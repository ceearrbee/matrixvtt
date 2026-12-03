// Skill rows roll through one stretched button, with edit controls beside it rather than inside it.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, screen } from '@testing-library/preact';
import { Skills } from '../ui/Skills.jsx';

afterEach(cleanup);

function makeUi({ skills = undefined } = {}) {
  const character = { id: 'c1', skills: { stealth: 4 }, skill_proficiencies: [], attributes: { dex: 14 } };
  return /** @type {any} */ ({
    state: {
      getCurrentCharacter: () => character,
      canEditEntity: () => true,
      settings: { systemConfig: { skills, attributes: [{ key: 'dex', label: 'DEX' }], formulas: { proficiency_bonus: 2 } } },
    },
    rollSkillCheck: vi.fn(),
    cycleSkillProficiency: vi.fn(),
    showAddSkillOverrideForm: vi.fn(),
    deleteSkillOverride: vi.fn(),
  });
}

function expectNoNestedButtons() {
  for (const el of document.querySelectorAll('[role="button"], button')) {
    expect(el.querySelector('button, [role="button"]')).toBeNull();
  }
}

describe('skill rows', () => {
  it('rolls a ruleset skill from its row button and cycles proficiency separately', () => {
    const ui = makeUi({ skills: [{ key: 'stealth', label: 'Stealth', attribute: 'dex' }] });
    render(h(Skills, { ui }));
    expectNoNestedButtons();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /^Roll Stealth/ }));
    expect(ui.rollSkillCheck).toHaveBeenCalledWith('Stealth', expect.any(Number));
    fireEvent.click(screen.getByRole('button', { name: /Proficiency/ }));
    expect(ui.cycleSkillProficiency).toHaveBeenCalledWith('stealth');
    expect(ui.rollSkillCheck).toHaveBeenCalledTimes(1);
  });

  it('rolls a custom skill and edits it without rolling', () => {
    const ui = makeUi();
    render(h(Skills, { ui }));
    expectNoNestedButtons();
    fireEvent.click(screen.getByRole('button', { name: /^Roll stealth/ }));
    expect(ui.rollSkillCheck).toHaveBeenCalledWith('stealth', 4);
    fireEvent.click(screen.getByRole('button', { name: 'Edit stealth' }));
    expect(ui.showAddSkillOverrideForm).toHaveBeenCalledWith('stealth');
    expect(ui.rollSkillCheck).toHaveBeenCalledTimes(1);
  });
});
