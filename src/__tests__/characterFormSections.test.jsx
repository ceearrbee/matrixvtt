/**
 * Phase F item 6: character_form entries carry `help`, and a `section`
 * kind groups fields under a title, collapsed when `advanced`.
 */
import { describe, it, expect } from 'vitest';
import { h } from 'preact';
import { render } from '@testing-library/preact';
import { renderFormFields } from '../ui/characterFormFields.js';
import { rulesetHasFormField, flattenFormFields } from '../ui/entity-form/system-fields.js';
import { validateRuleset } from '../engine/validateRuleset.js';
import dnd5e from '../content/rulesets/dnd5e.json' with { type: 'json' };
import risus from '../content/rulesets/risus.json' with { type: 'json' };

function mount(fields, entity = {}, isEdit = false) {
  const ui = { state: { settings: { systemConfig: {
    character_form: { fields },
    attributes: [{ key: 'str', label: 'STR', default: 10 }],
  } } } };
  return render(h('div', null, renderFormFields(ui, entity, isEdit))).container;
}

describe('character_form help text', () => {
  it('renders help under each input kind and links it with aria-describedby', () => {
    const c = mount([
      { kind: 'text', id: 'species', label: 'Species', help: 'Your people.' },
      { kind: 'number', id: 'ac', label: 'AC', help: 'Armour class.' },
      { kind: 'textarea', id: 'notes', label: 'Notes', help: 'Anything else.' },
    ]);
    for (const [id, text] of [['species', 'Your people.'], ['ac', 'Armour class.'], ['notes', 'Anything else.']]) {
      const input = c.querySelector(`#entity-${id}`);
      const helpId = input.getAttribute('aria-describedby');
      expect(helpId).toBeTruthy();
      expect(c.querySelector(`#${helpId}`).textContent).toBe(text);
    }
    expect(c.querySelector('#entity-notes').className).toBe('form-textarea');
  });

  it('omits the help line when no help is given', () => {
    const c = mount([{ kind: 'text', id: 'species', label: 'Species' }]);
    expect(c.querySelector('#entity-species').hasAttribute('aria-describedby')).toBe(false);
    expect(c.querySelector('.form-hint')).toBeNull();
  });
});

describe('character_form sections', () => {
  it('renders a titled fieldset holding nested rows', () => {
    const c = mount([{ kind: 'section', title: 'Health', fields: [
      { kind: 'row', fields: [{ kind: 'number', id: 'hp_max', label: 'HP Max' }] },
    ] }]);
    const fs = c.querySelector('fieldset.form-section');
    expect(fs.querySelector('legend').textContent).toBe('Health');
    expect(fs.querySelector('#entity-hp-max')).toBeTruthy();
  });

  it('renders an advanced section collapsed in a details element', () => {
    const c = mount([{ kind: 'section', title: 'Personality', advanced: true, fields: [
      { kind: 'textarea', id: 'flaws', label: 'Flaws' },
    ] }]);
    const det = c.querySelector('details.form-section--advanced');
    expect(det.open).toBe(false);
    expect(det.querySelector('summary').textContent).toBe('Personality');
    expect(det.querySelector('#entity-flaws')).toBeTruthy();
  });

  it('drops the Attributes header inside a section, which already has a title', () => {
    const c = mount([{ kind: 'section', title: 'Ability scores', fields: [{ kind: 'attributes' }] }]);
    expect(c.querySelector('.section-header')).toBeNull();
    expect(mount([{ kind: 'attributes' }]).querySelector('.section-header').textContent).toBe('Attributes');
  });
});

describe('form field walkers see inside sections', () => {
  it('flattenFormFields reaches leaves under section and row', () => {
    const ids = flattenFormFields([{ kind: 'section', title: 'S', fields: [
      { kind: 'row', fields: [{ kind: 'number', id: 'ac' }] }, { kind: 'attributes' },
    ] }]).map((f) => f.id ?? f.kind);
    expect(ids).toEqual(['ac', 'attributes']);
  });

  it('rulesetHasFormField finds ids nested in sections', () => {
    const rs = { character_form: { fields: [{ kind: 'section', title: 'S', fields: [
      { kind: 'row', fields: [{ kind: 'number', id: 'speed' }] },
    ] }] } };
    expect(rulesetHasFormField(rs, 'speed')).toBe(true);
    expect(rulesetHasFormField(rs, 'ac')).toBe(false);
  });
});

describe('validateRuleset section shape', () => {
  const base = { meta: { name: 'x' }, attributes: [{ key: 'a', label: 'A' }], dice: { check: '1d20' } };
  it('requires a title and a fields array on sections', () => {
    const errors = validateRuleset({ ...base, character_form: { fields: [{ kind: 'section' }] } }).errors.join('\n');
    expect(errors).toContain('character_form.fields[0].fields');
    expect(errors).toContain('character_form.fields[0].title');
  });
});

describe('bundled rulesets', () => {
  it('dnd5e groups its form into sections with Personality advanced', () => {
    const sections = dnd5e.character_form.fields.filter((f) => f.kind === 'section');
    expect(sections.map((s) => s.title)).toContain('Personality');
    expect(sections.find((s) => s.title === 'Personality').advanced).toBe(true);
    expect(dnd5e.character_form.fields.every((f) => f.kind === 'section')).toBe(true);
  });

  it.each([['dnd5e', dnd5e], ['risus', risus]])('%s gives every input field help text', (_n, rs) => {
    const leaves = flattenFormFields(rs.character_form.fields).filter((f) => f.id);
    expect(leaves.length).toBeGreaterThan(0);
    for (const f of leaves) expect(f.help, `${f.id} has no help`).toBeTruthy();
  });

  it.each([['dnd5e', dnd5e], ['risus', risus]])('%s passes validation', (_n, rs) => {
    const check = validateRuleset(rs);
    expect(check.valid, check.errors.join(', ')).toBe(true);
  });
});
