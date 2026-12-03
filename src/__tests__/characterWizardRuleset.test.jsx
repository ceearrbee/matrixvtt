// The wizard follows the ruleset's character_wizard block: ability inputs
// start at the declared default, a standard array fills them in order, and
// the class and level answers are stored together.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from '@testing-library/preact';
import { showCharacterWizard } from '../ui/character-wizard.js';
import { closeAllOpenModals } from '../ui/modal-host.js';
import dnd5e from '../content/rulesets/dnd5e.json';
import risus from '../content/rulesets/risus.json';

function makeUi(systemConfig, updateCharacter = vi.fn().mockResolvedValue(undefined)) {
  return /** @type {any} */ ({
    state: { settings: { system: 'anything', systemConfig }, updateCharacter },
    render: vi.fn(),
    _toast: vi.fn(),
  });
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const field = (id) => /** @type {HTMLInputElement} */ (document.getElementById(id));
const modal = () => document.getElementById('char-wizard-modal');
const button = (text) => /** @type {HTMLButtonElement} */ (
  Array.from(modal().querySelectorAll('button')).find((b) => b.textContent.trim() === text));
const submit = async () => {
  await act(async () => {
    document.getElementById('wizard-step-form')
      .dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    await flush();
  });
};
const SCORES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const scores = () => SCORES.map((k) => field(`wiz-${k}`).value);

async function openAbilityStep(ui) {
  act(() => { showCharacterWizard(ui); });
  field('wiz-name').value = 'Sora';
  await submit();
}

describe('character wizard from the ruleset block', () => {
  beforeEach(() => { document.body.innerHTML = ''; });
  afterEach(() => { closeAllOpenModals(); });

  it('labels the class field Class and keeps level to step 3', async () => {
    act(() => { showCharacterWizard(makeUi(dnd5e)); });
    expect(modal().querySelector('label[for="wiz-class_level"]').textContent).toContain('Class');
    expect(modal().querySelector('label[for="wiz-class_level"]').textContent).not.toContain('Level');
    expect(field('wiz-level')).toBeNull();
  });

  it('starts every ability score at the ruleset default', async () => {
    await openAbilityStep(makeUi(dnd5e));
    expect(scores()).toEqual(['10', '10', '10', '10', '10', '10']);
  });

  it('Use the standard array fills the scores in order and they stay editable', async () => {
    await openAbilityStep(makeUi(dnd5e));
    act(() => { button('Use the standard array').click(); });
    expect(scores()).toEqual(['15', '14', '13', '12', '10', '8']);
    field('wiz-str').value = '16';
    expect(field('wiz-str').value).toBe('16');
  });

  it('offers no standard array when the ruleset declares none', async () => {
    act(() => { showCharacterWizard(makeUi(risus)); });
    field('wiz-name').value = 'Sora';
    await submit();
    expect(button('Use the standard array')).toBeUndefined();
  });

  it('saves class and level together as the sheet shows them', async () => {
    const updateCharacter = vi.fn().mockResolvedValue(undefined);
    act(() => { showCharacterWizard(makeUi(dnd5e, updateCharacter)); });
    field('wiz-name').value = 'Sora';
    field('wiz-class_level').value = 'Ranger';
    await submit();
    await submit();
    field('wiz-level').value = '3';
    await submit();
    const saved = updateCharacter.mock.calls[0][1];
    expect(saved.class_level).toBe('Ranger 3');
    expect(saved.level).toBe(3);
    expect(saved.attributes.str).toBe(10);
  });

  it('opens the generic wizard when the block declares no steps', () => {
    const empty = { attributes: risus.attributes, character_wizard: { steps: [] } };
    act(() => { showCharacterWizard(makeUi(empty)); });
    expect(field('wiz-name')).toBeTruthy();
  });
});
