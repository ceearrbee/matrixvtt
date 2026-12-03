// The character wizard is built on the form kit: Cancel and the primary
// button come from FormFooter, steps are an ordered list, and a failed save
// raises the shared error notice.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from '@testing-library/preact';
import { showCharacterWizard } from '../ui/character-wizard.js';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { VTT_EVENTS } from '../utils/constants.js';

const ruleset = { attributes: [{ key: 'might', label: 'Might', min: 0, max: 5 }] };

function makeUi(updateCharacter = vi.fn().mockResolvedValue(undefined)) {
  return /** @type {any} */ ({
    state: { settings: { system: 'risus', systemConfig: ruleset }, updateCharacter },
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

describe('character wizard on the form kit', () => {
  beforeEach(() => { document.body.innerHTML = ''; });
  afterEach(() => { closeAllOpenModals(); });

  it('puts Cancel and Next in a kit footer on the first step', () => {
    act(() => { showCharacterWizard(makeUi()); });
    expect(modal().querySelector('.form-footer')).toBeTruthy();
    expect(button('Cancel')).toBeTruthy();
    expect(button('Next')).toBeTruthy();
    expect(button('Back')).toBeUndefined();
  });

  it('Cancel closes an untouched wizard', () => {
    act(() => { showCharacterWizard(makeUi()); });
    act(() => { button('Cancel').click(); });
    expect(modal()).toBeNull();
  });

  it('marks the current step in an ordered list', async () => {
    act(() => { showCharacterWizard(makeUi()); });
    const current = () => modal().querySelector('ol.wizard-progress [aria-current="step"]');
    expect(current().textContent).toBe('Name and basics');
    field('wiz-name').value = 'Sora';
    await submit();
    expect(current().textContent).toBe('Attributes');
    expect(button('Back')).toBeTruthy();
    expect(button('Create character')).toBeTruthy();
  });

  it('labels every input without a placeholder copy of the label', () => {
    act(() => { showCharacterWizard(makeUi()); });
    const input = field('wiz-name');
    expect(modal().querySelector('label[for="wiz-name"]').textContent).toContain('Name');
    expect(input.getAttribute('placeholder')).toBeNull();
  });

  it('raises the shared error notice and stays open when the save fails', async () => {
    expectConsoleError('[describeError] Could not save your character');
    expectConsoleError('[ErrorNotification] [state_write] Could not save your character');
    expectConsoleError('[ErrorNotification] Original error: Error: 429');
    const onError = vi.fn();
    window.addEventListener(VTT_EVENTS.ERROR, onError);
    act(() => { showCharacterWizard(makeUi(vi.fn().mockRejectedValue(new Error('429')))); });
    field('wiz-name').value = 'Sora';
    await submit();
    field('wiz-might').value = '3';
    await submit();
    window.removeEventListener(VTT_EVENTS.ERROR, onError);
    expect(onError).toHaveBeenCalledOnce();
    expect(modal()).toBeTruthy();
    expect(button('Create character').disabled).toBe(false);
  });

  it('a blank first step does not count as unsaved work', async () => {
    act(() => { showCharacterWizard(makeUi()); });
    await submit();
    act(() => { button('Cancel').click(); });
    expect(document.getElementById('char-wizard-modal-discard-confirm')).toBeNull();
    expect(modal()).toBeNull();
  });
});
