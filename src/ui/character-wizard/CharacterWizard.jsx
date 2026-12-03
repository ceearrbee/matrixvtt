/**
 * Step-by-step character creation on the form kit. Answers from earlier
 * steps live in `saved`; each step's inputs remount with those values as
 * defaults, so Back and Next never lose what was typed.
 */
import { h } from 'preact';
import { useState, useRef, useEffect } from 'preact/hooks';
import { Modal } from '../Modal.jsx';
import { Field } from '../form-kit/Field.jsx';
import { Section } from '../form-kit/Section.jsx';
import { FormFooter } from '../form-kit/FormFooter.jsx';
import { useFormSubmit } from '../form-kit/useFormSubmit.js';
import { readFieldValues } from '../form-snapshot.js';
import {
  getWizardSteps, buildCharacterFromWizardData, wizardStepSchema, stepFields, hasSavedValues,
} from './wizard-data.js';

function keepTypedValues(form, step, saved) {
  for (const f of step.fields) {
    const raw = form.querySelector(`#wiz-${f.key}`).value;
    if (f.type !== 'int') saved[f.key] = raw;
    else if (raw === '') delete saved[f.key];
    else saved[f.key] = Number(raw);
  }
}

function StepProgress({ steps, index }) {
  return h('ol', { class: 'wizard-progress', 'aria-label': 'Steps' }, steps.map((s, i) =>
    h('li', {
      key: s.id,
      class: i < index ? 'wizard-progress__step wizard-progress__step--done' : 'wizard-progress__step',
      'aria-current': i === index ? 'step' : undefined,
    }, s.label)));
}

function StandardArrayButton({ step, formRef }) {
  const fillScores = () => {
    step.fields.forEach((f, i) => {
      const input = formRef.current.querySelector(`#wiz-${f.key}`);
      if (input && step.standardArray[i] !== undefined) input.value = step.standardArray[i];
    });
  };
  return h('div', { class: 'wizard-standard-array' }, [
    h('button', { type: 'button', class: 'dbt', onClick: fillScores }, 'Use the standard array'),
    h('p', { class: 'form-hint' },
      `Fills the scores in order with ${step.standardArray.join(', ')}. You can change any score afterward.`),
  ]);
}

function StepField({ field, value }) {
  const id = `wiz-${field.key}`;
  if (field.type !== 'int') {
    return h(Field, { id, label: field.label }, (attrs) =>
      h('input', { type: 'text', ...attrs, defaultValue: value ?? '' }));
  }
  return h(Field, { id, label: field.label }, (attrs) =>
    h('input', { type: 'number', ...attrs, min: field.min, max: field.max, defaultValue: value ?? '' }));
}

export function CharacterWizard({ ui, onClose }) {
  const ruleset = ui.state.settings.systemConfig;
  const steps = getWizardSteps(ruleset);
  const [index, setIndex] = useState(0);
  const saved = useRef({});
  const formRef = useRef(null);
  const stepSnapshot = useRef('');
  const step = steps[index];
  const isLast = index === steps.length - 1;

  useEffect(() => {
    stepSnapshot.current = readFieldValues(formRef.current);
    formRef.current.querySelector(`#wiz-${step.fields[0].key}`)?.focus();
  }, [index]);

  const isDirty = () => hasSavedValues(saved.current)
    || readFieldValues(formRef.current) !== stepSnapshot.current;

  const save = async (values) => {
    Object.assign(saved.current, values);
    if (!isLast) {
      setIndex(index + 1);
      return false;
    }
    const character = buildCharacterFromWizardData(saved.current, ruleset);
    character.id = 'char-' + Date.now();
    character.player_user_id = ui.widgetManager?.userId ?? null;
    await ui.state.updateCharacter(character.id, character);
    ui.render();
    ui._toast(`${character.name || 'Character'} created.`, 'success');
  };

  const { onSubmit, busy } = useFormSubmit({
    formRef, fields: stepFields(step), schema: wizardStepSchema(step), save, onClose,
    action: 'save your character',
  });

  const onBack = () => {
    keepTypedValues(formRef.current, step, saved.current);
    setIndex(index - 1);
  };

  return h(Modal, {
    id: 'char-wizard-modal',
    title: 'Create character',
    maxWidth: '480px',
    autoFocusSelector: `#wiz-${steps[0].fields[0].key}`,
    isDirty,
    onClose,
  }, [
    h(StepProgress, { steps, index }),
    h('form', { id: 'wizard-step-form', ref: formRef, onSubmit, noValidate: true }, [
      h(Section, { key: step.id, title: step.label }, [
        step.standardArray && h(StandardArrayButton, { step, formRef }),
        ...step.fields.map((f) => h(StepField, {
          key: f.key,
          field: f,
          value: saved.current[f.key] ?? (step.kind === 'attributes' ? f.default : undefined),
        })),
      ]),
      h('p', { class: 'form-hint' },
        'Your character is saved with this campaign, and everyone in the campaign sees changes as you make them.'),
      h(FormFooter, {
        submitLabel: isLast ? 'Create character' : 'Next',
        onCancel: onClose,
        onBack: index > 0 ? onBack : null,
        busy,
      }),
    ]),
  ]);
}
