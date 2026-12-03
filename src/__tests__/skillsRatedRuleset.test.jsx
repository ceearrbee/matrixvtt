// Rulesets without a proficiency formula (FATE, PbtA, OpenD6) list their
// skills with an editable rating instead of D&D proficiency dots.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, screen } from '@testing-library/preact';
import { Skills } from '../ui/Skills.jsx';
import { attachDataMethods } from '../ui/data-wiring.js';
import * as skillsTab from '../ui/skills-tab.js';

afterEach(cleanup);

function makeUi(systemConfig) {
  const character = { id: 'c1', skills: { lore: 4 }, attributes: {} };
  return /** @type {any} */ ({
    state: {
      getCurrentCharacter: () => character,
      canEditEntity: () => true,
      settings: { systemConfig },
    },
    _calcModifier: () => 0,
    rollSkillCheck: vi.fn(),
    cycleSkillProficiency: vi.fn(),
    showAddSkillOverrideForm: vi.fn(),
    deleteSkillOverride: vi.fn(),
  });
}

const fateSkills = [
  { key: 'lore', label: 'Lore' },
  { key: 'will', label: 'Will' },
];

describe('skills in a ruleset with no proficiency formula', () => {
  it('renders skills that name no attribute', () => {
    render(h(Skills, { ui: makeUi({ skills: fateSkills }) }));
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('button', { name: /^Roll Lore/ }).getAttribute('aria-label')).toMatch(/\+4/);
  });

  it('offers an edit button for the rating instead of proficiency dots', () => {
    const ui = makeUi({ skills: fateSkills });
    render(h(Skills, { ui }));
    expect(screen.queryByRole('button', { name: /Proficiency/ })).toBeNull();
    expect(screen.queryByText(/toggle proficiency/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Will' }));
    expect(ui.showAddSkillOverrideForm).toHaveBeenCalledWith('will');
    expect(ui.rollSkillCheck).not.toHaveBeenCalled();
  });
});

describe('showAddSkillOverrideForm wiring', () => {
  it('passes the skill key through so Edit opens that skill', () => {
    const spy = vi.spyOn(skillsTab, 'showAddSkillOverrideForm').mockImplementation(() => {});
    const ui = /** @type {any} */ ({ state: {} });
    attachDataMethods(ui);
    ui.showAddSkillOverrideForm('lore');
    expect(spy).toHaveBeenCalledWith(ui, 'lore');
    spy.mockRestore();
  });
});
