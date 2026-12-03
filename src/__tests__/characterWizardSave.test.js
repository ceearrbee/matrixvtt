// The wizard closes only after the character saves, stays open on a failed
// save, and Back keeps what was typed on the step being left.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { showCharacterWizard } from '../ui/character-wizard.js';
import { canEditEntity } from '../state/reader.js';

const ruleset = { attributes: [{ key: 'might', label: 'Might', min: 0, max: 5 }] };

function makeUi(updateCharacter) {
  return /** @type {any} */ ({
    state: { settings: { system: 'risus', systemConfig: ruleset }, updateCharacter },
    render: vi.fn(),
    _toast: vi.fn(),
  });
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const field = (id) => /** @type {HTMLInputElement} */ (document.getElementById(id));
const submit = () => document.getElementById('wizard-step-form')
  .dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));

async function fillAndFinish(ui) {
  showCharacterWizard(ui);
  field('wiz-name').value = 'Sora';
  submit();
  await flush();
  field('wiz-might').value = '3';
  submit();
  await flush();
}

describe('character wizard save', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it('closes after a successful save', async () => {
    const ui = makeUi(vi.fn().mockResolvedValue(undefined));
    await fillAndFinish(ui);
    expect(ui.state.updateCharacter).toHaveBeenCalledOnce();
    expect(document.getElementById('char-wizard-modal')).toBeNull();
  });

  it('stays open with the typed values when the save fails', async () => {
    expectConsoleError('[describeError] Could not save your character');
    expectConsoleError('[ErrorNotification] [state_write] Could not save your character');
    expectConsoleError('[ErrorNotification] Original error: Error: 429');
    const ui = makeUi(vi.fn().mockRejectedValue(new Error('429')));
    await fillAndFinish(ui);
    expect(document.getElementById('char-wizard-modal')).toBeTruthy();
    expect(field('wiz-might').value).toBe('3');
  });

  it('Back keeps the values typed on the current step', async () => {
    showCharacterWizard(makeUi(vi.fn()));
    field('wiz-name').value = 'Sora';
    submit();
    await flush();
    field('wiz-might').value = '4';
    Array.from(document.querySelectorAll('#char-wizard-modal button')).find((b) => b.textContent === 'Back').click();
    await flush();
    expect(field('wiz-name').value).toBe('Sora');
    submit();
    await flush();
    expect(field('wiz-might').value).toBe('4');
  });

  it('does not mention Matrix in the player-facing note', () => {
    showCharacterWizard(makeUi(vi.fn()));
    expect(document.getElementById('char-wizard-modal').textContent).not.toMatch(/matrix/i);
  });

  it('assigns the creator as owner so a non-GM player can edit their wizard-created character', async () => {
    const updateCharacter = vi.fn().mockResolvedValue(undefined);
    const ui = /** @type {any} */ ({
      ...makeUi(updateCharacter),
      widgetManager: { userId: '@alice:s' },
    });
    await fillAndFinish(ui);
    const [, saved] = updateCharacter.mock.calls[0];
    expect(saved.player_user_id).toBe('@alice:s');
    expect(canEditEntity({
      widgetManager: { userId: '@alice:s' },
      powerLevels: { users: { '@alice:s': 0 } },
    }, saved)).toBe(true);
  });
});
