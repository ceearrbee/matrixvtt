/**
 * The shared form kit: Field, Section, FormFooter, useFormSubmit.
 * Help text is a visible line tied to its input, never a `title=` tooltip,
 * because tooltips do not show on touch.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/preact';
import { h } from 'preact';
import { useRef } from 'preact/hooks';
import * as v from 'valibot';
import { Field } from '../ui/form-kit/Field.jsx';
import { Section } from '../ui/form-kit/Section.jsx';
import { FormFooter } from '../ui/form-kit/FormFooter.jsx';
import { useFormSubmit } from '../ui/form-kit/useFormSubmit.js';
import { applyFieldErrors } from '../utils/forms.js';
import { VTT_EVENTS } from '../utils/constants.js';

afterEach(cleanup);

describe('Field', () => {
  it('labels the input and ties the help line to it', () => {
    const { container } = render(h(Field, { id: 'f-name', label: 'Name', help: 'Shown on the map.' },
      (attrs) => h('input', { type: 'text', ...attrs })));
    const input = container.querySelector('#f-name');
    const label = container.querySelector('label[for="f-name"]');
    expect(label.textContent).toBe('Name');
    const help = container.querySelector('#f-name-help');
    expect(help.textContent).toBe('Shown on the map.');
    expect(input.getAttribute('aria-describedby')).toBe('f-name-help');
    expect(input.hasAttribute('title')).toBe(false);
  });

  it('marks a required field visibly and for assistive tech', () => {
    const { container } = render(h(Field, { id: 'f-req', label: 'Name', required: true },
      (attrs) => h('input', { type: 'text', ...attrs })));
    const input = container.querySelector('#f-req');
    expect(input.required).toBe(true);
    expect(input.getAttribute('aria-required')).toBe('true');
    expect(container.querySelector('label').textContent).toContain('*');
  });

  it('leaves aria-describedby off when there is no help', () => {
    const { container } = render(h(Field, { id: 'f-x', label: 'X' },
      (attrs) => h('input', { type: 'text', ...attrs })));
    expect(container.querySelector('#f-x').hasAttribute('aria-describedby')).toBe(false);
  });
});

describe('applyFieldErrors keeps the help line described', () => {
  it('adds the error id next to the help id and removes only the error id', () => {
    const { container } = render(h(Field, { id: 'f-hp', label: 'HP', help: 'Whole number.' },
      (attrs) => h('input', { type: 'number', ...attrs })));
    const fields = { hp: { id: 'f-hp', type: 'int' } };
    applyFieldErrors(container, { hp: 'Required' }, fields);
    const input = container.querySelector('#f-hp');
    expect(input.getAttribute('aria-describedby')).toBe('f-hp-help f-hp-error');
    applyFieldErrors(container, {}, fields);
    expect(input.getAttribute('aria-describedby')).toBe('f-hp-help');
  });
});

describe('Section', () => {
  it('renders a titled group', () => {
    const { container } = render(h(Section, { title: 'Basics' }, h('input', { id: 'a' })));
    expect(container.querySelector('fieldset legend').textContent).toBe('Basics');
    expect(container.querySelector('fieldset #a')).toBeTruthy();
  });

  it('renders an advanced section collapsed', () => {
    const { container } = render(h(Section, { title: 'Advanced', advanced: true }, h('input', { id: 'b' })));
    const details = container.querySelector('details');
    expect(details.open).toBe(false);
    expect(details.querySelector('summary').textContent).toBe('Advanced');
  });
});

describe('FormFooter', () => {
  it('puts Cancel first and a submit button with the plain label last', () => {
    const onCancel = vi.fn();
    const { container } = render(h(FormFooter, { submitLabel: 'Save map', onCancel }));
    const buttons = [...container.querySelectorAll('.form-actions button')];
    expect(buttons.map((b) => b.textContent)).toEqual(['Cancel', 'Save map']);
    expect(buttons[1].type).toBe('submit');
    buttons[0].click();
    expect(onCancel).toHaveBeenCalled();
  });

  it('disables the submit button while busy', () => {
    const { container } = render(h(FormFooter, { submitLabel: 'Save', onCancel: () => {}, busy: true }));
    expect(container.querySelector('button[type="submit"]').disabled).toBe(true);
  });

  it('gives the Cancel and submit buttons ids when asked', () => {
    const { container } = render(h(FormFooter, {
      submitLabel: 'Save', onCancel: () => {}, cancelId: 'x-cancel', submitId: 'x-save',
    }));
    expect(container.querySelector('#x-cancel').textContent).toBe('Cancel');
    expect(container.querySelector('#x-save').textContent).toBe('Save');
  });

  it('puts Back beside the primary button when onBack is given', () => {
    const onBack = vi.fn();
    const { container } = render(h(FormFooter, { submitLabel: 'Next', onCancel: () => {}, onBack }));
    const group = container.querySelector('.form-footer__primary');
    expect([...group.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Back', 'Next']);
    group.querySelector('button').click();
    expect(onBack).toHaveBeenCalled();
  });
});

const schema = v.object({ name: v.pipe(v.string(), v.nonEmpty('Name is required')) });
const fields = { name: { id: 'k-name' } };

function KitForm({ save, onClose }) {
  const formRef = useRef(null);
  const { onSubmit, busy } = useFormSubmit({ formRef, fields, schema, save, onClose, action: 'save the thing' });
  return h('form', { ref: formRef, onSubmit }, [
    h(Field, { id: 'k-name', label: 'Name' }, (attrs) => h('input', { type: 'text', ...attrs })),
    h(FormFooter, { submitLabel: 'Save', onCancel: onClose, busy }),
  ]);
}

async function submit(container) {
  await act(async () => { fireEvent.submit(container.querySelector('form')); });
}

describe('useFormSubmit', () => {
  it('shows field errors and does not save when validation fails', async () => {
    const save = vi.fn();
    const onClose = vi.fn();
    const { container } = render(h(KitForm, { save, onClose }));
    await submit(container);
    expect(save).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(container.querySelector('#k-name-error').textContent).toBe('Name is required');
  });

  it('saves the values and closes on success', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    const { container } = render(h(KitForm, { save, onClose }));
    container.querySelector('#k-name').value = 'Goblin';
    await submit(container);
    expect(save).toHaveBeenCalledWith({ name: 'Goblin' });
    expect(onClose).toHaveBeenCalled();
  });

  it('stays open when save returns false', async () => {
    const onClose = vi.fn();
    const { container } = render(h(KitForm, { save: () => false, onClose }));
    container.querySelector('#k-name').value = 'Goblin';
    await submit(container);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('reports a failed save and stays open', async () => {
    expectConsoleError(/\[describeError\] Could not save the thing/);
    expectConsoleError(/\[ErrorNotification\]/);
    const onClose = vi.fn();
    const seen = [];
    const listener = (e) => seen.push(e.detail);
    window.addEventListener(VTT_EVENTS.ERROR, listener);
    const save = vi.fn().mockRejectedValue(new Error('429'));
    const { container } = render(h(KitForm, { save, onClose }));
    container.querySelector('#k-name').value = 'Goblin';
    await submit(container);
    window.removeEventListener(VTT_EVENTS.ERROR, listener);
    expect(onClose).not.toHaveBeenCalled();
    expect(seen).toHaveLength(1);
    expect(container.querySelector('button[type="submit"]').disabled).toBe(false);
  });
});

describe('readFieldValues', () => {
  it('ignores fields inside a data-snapshot-skip host', async () => {
    const { readFieldValues } = await import('../ui/form-snapshot.js');
    const root = document.createElement('div');
    root.innerHTML = '<input value="a"><div data-snapshot-skip><input value="b"></div>';
    expect(readFieldValues(root)).toBe('a');
  });
});
