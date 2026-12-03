/**
 * The last five forms off the kit now use Field and FormFooter: Cancel on
 * the left, the primary action on the right, labels with visible help.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, fireEvent, waitFor } from '@testing-library/preact';
import { h } from 'preact';
import { RegisterPanel } from '../standalone/RegisterPanel.jsx';
import { showInvitePlayerModal } from '../ui/InvitePlayerModal.jsx';
import { showAddSkillOverrideForm } from '../ui/skills-tab.js';
import { showPinForm } from '../map/actions/pins.js';
import { showAddTokenDialog } from '../map/actions/tokens.js';
import { closeAllOpenModals } from '../ui/modal-host.js';

afterEach(() => {
  closeAllOpenModals();
  cleanup();
  document.body.innerHTML = '';
});

const $ = (sel) => /** @type {any} */ (document.querySelector(sel));
const footerLabels = (form) =>
  [...form.querySelectorAll('.form-footer button')].map((b) => b.textContent);

describe('RegisterPanel', () => {
  const UIA = {
    session: 's1',
    flows: [{ stages: ['m.login.registration_token', 'm.login.terms'] }],
    params: { 'm.login.terms': { policies: { p: { version: '1', en: { name: 'Privacy', url: 'https://hs.test/p' } } } } },
  };
  const makeApp = (register) => /** @type {any} */ ({
    resolvedHs: 'https://hs.test',
    MatrixClient: Object.assign(function FakeClient() {}, {
      discoverHomeserver: vi.fn().mockResolvedValue('https://hs.test'),
      register: register ?? vi.fn().mockResolvedValue({ done: false, uia: UIA }),
    }),
  });

  async function mount(onBack = vi.fn(), register = undefined) {
    const view = render(h(RegisterPanel, { app: makeApp(register), onLogin: vi.fn(), onBack }));
    await waitFor(() => expect(view.container.querySelector('#register-form')).not.toBeNull());
    return { ...view, onBack };
  }

  it('puts Cancel left and Create account right in the form footer', async () => {
    const { container, onBack } = await mount();
    const form = container.querySelector('#register-form');
    expect(footerLabels(form)).toEqual(['Cancel', 'Create account']);
    expect(form.querySelector('button[type="submit"]').classList.contains('btn-primary')).toBe(true);
    form.querySelector('.form-footer button').click();
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('asks for the invite code from your server, with a visible help line', async () => {
    const { container } = await mount();
    expect(container.querySelector('label[for="register-token"]').textContent).toContain('Invite code from your server');
    expect(container.textContent).not.toMatch(/registration token/i);
    expect(container.querySelector('#register-token-help').textContent).toMatch(/server admin/i);
  });

  it('says "invite code" when the server rejects it', async () => {
    const register = vi.fn()
      .mockResolvedValueOnce({ done: false, uia: UIA })
      .mockResolvedValueOnce({ done: false, uia: { ...UIA, completed: [] } });
    const { container, getByText } = await mount(vi.fn(), register);
    const type = (id, value) => {
      const el = container.querySelector(`#${id}`);
      el.value = value;
      fireEvent.input(el);
    };
    type('register-username', 'newbie');
    type('register-password', 'hunter2hunter2');
    type('register-token', 'WRONG');
    fireEvent.click(container.querySelector('#register-terms'));
    fireEvent.submit(container.querySelector('#register-form'));
    await waitFor(() => expect(getByText(/invite code was not accepted/i)).toBeTruthy());
  });

  it('keeps Cancel on the email wait screen too', async () => {
    const EMAIL = { session: 'e', flows: [{ stages: ['m.login.email.identity'] }], params: {} };
    const app = makeApp(vi.fn().mockResolvedValue({ done: false, uia: EMAIL }));
    app.MatrixClient.requestRegisterEmailToken = vi.fn().mockResolvedValue({ sid: 'sid' });
    const onBack = vi.fn();
    const { container } = render(h(RegisterPanel, { app, onLogin: vi.fn(), onBack }));
    await waitFor(() => expect(container.querySelector('#register-email')).not.toBeNull());
    for (const [id, value] of [['register-username', 'n'], ['register-password', 'p'], ['register-email', 'a@b.co']]) {
      container.querySelector(`#${id}`).value = value;
    }
    fireEvent.submit(container.querySelector('#register-form'));
    await waitFor(() => expect(container.textContent).toMatch(/check your email/i));
    const labels = [...container.querySelectorAll('.form-footer button')].map((b) => b.textContent);
    expect(labels).toEqual(['Cancel', 'I\'ve verified, continue']);
    expect(container.textContent).toMatch(/resend email/i);
  });
});

describe('InvitePlayerModal', () => {
  const makeUi = () => /** @type {any} */ ({
    state: { settings: { name: 'Camp' } },
    _toast: vi.fn(),
    widgetManager: {
      roomId: '!r:hs.example',
      getRoomState: vi.fn().mockResolvedValue([{ type: 'm.room.join_rules', content: { join_rule: 'knock' } }]),
      inviteUser: vi.fn().mockResolvedValue({}),
    },
  });

  it('makes Copy link the primary button', async () => {
    showInvitePlayerModal(makeUi());
    await waitFor(() => expect($('#copy-player-link-btn')).not.toBeNull());
    expect($('#copy-player-link-btn').textContent).toBe('Copy link');
    expect($('#copy-player-link-btn').classList.contains('btn-primary')).toBe(true);
    expect($('#invite-matrix-to-link') && $('#copy-matrix-link-btn').classList.contains('btn-primary')).toBeFalsy();
  });

  it('sends a Matrix invite from a kit form with Cancel and Send invite', async () => {
    showInvitePlayerModal(makeUi());
    await waitFor(() => expect($('#invite-user-id')).not.toBeNull());
    const form = $('#invite-user-id').closest('form');
    expect(footerLabels(form)).toEqual(['Cancel', 'Send invite']);
    expect(form.querySelector('label[for="invite-user-id"]').textContent).toBe('Matrix ID');
    expect($('#send-invite-btn').type).toBe('submit');
  });

  it('Cancel on the Matrix form clears it and folds the disclosure', async () => {
    showInvitePlayerModal(makeUi());
    await waitFor(() => expect($('#invite-user-id')).not.toBeNull());
    const details = $('#invite-user-id').closest('details');
    details.open = true;
    $('#invite-user-id').value = '@a:b.c';
    $('#invite-user-id').closest('form').querySelector('.form-footer button').click();
    await waitFor(() => expect(details.open).toBe(false));
    expect($('#invite-user-id').value).toBe('');
  });
});

describe('skill override form', () => {
  function makeUi(updateCharacter = vi.fn().mockResolvedValue(undefined)) {
    const character = { id: 'c1', name: 'Kael', skills: { stealth: 2 } };
    return /** @type {any} */ ({
      updateCharacter,
      state: {
        getCurrentCharacter: () => character,
        getCurrentCharacterId: () => 'c1',
        updateCharacter,
      },
    });
  }

  it('adds with Cancel left and Add skill right', () => {
    showAddSkillOverrideForm(makeUi());
    const form = $('#skill-override-form');
    expect(footerLabels(form)).toEqual(['Cancel', 'Add skill']);
    expect(form.querySelector('label[for="skill-key"]').textContent).toContain('Skill name');
  });

  it('edits with Save skill, and the name stays fixed', () => {
    showAddSkillOverrideForm(makeUi(), 'stealth');
    expect(footerLabels($('#skill-override-form'))).toEqual(['Cancel', 'Save skill']);
    expect($('#skill-key').readOnly).toBe(true);
    expect($('#skill-bonus').value).toBe('2');
  });

  it('shows a field error and saves nothing when the name is blank', async () => {
    const ui = makeUi();
    showAddSkillOverrideForm(ui);
    fireEvent.submit($('#skill-override-form'));
    await waitFor(() => expect($('#skill-key').getAttribute('aria-invalid')).toBe('true'));
    expect(ui.state.updateCharacter).not.toHaveBeenCalled();
  });

  it('rejects a name of only spaces with a field error and saves nothing', async () => {
    const ui = makeUi();
    showAddSkillOverrideForm(ui);
    $('#skill-key').value = '   ';
    fireEvent.submit($('#skill-override-form'));
    await waitFor(() => expect($('#skill-key').getAttribute('aria-invalid')).toBe('true'));
    expect($('#skill-override-form').textContent).toContain('Skill name is required');
    expect(ui.state.updateCharacter).not.toHaveBeenCalled();
  });

  it('saves a snake_case key with its bonus and closes', async () => {
    const ui = makeUi();
    showAddSkillOverrideForm(ui);
    $('#skill-key').value = 'Sleight of Hand';
    $('#skill-bonus').value = '4';
    fireEvent.submit($('#skill-override-form'));
    await waitFor(() => expect(ui.state.updateCharacter).toHaveBeenCalled());
    const saved = ui.state.updateCharacter.mock.calls[0][1];
    expect(saved.skills).toEqual({ stealth: 2, sleight_of_hand: 4 });
    await waitFor(() => expect($('#skill-override-modal')).toBeNull());
  });
});

describe('pin form', () => {
  const makeMr = (addPin = vi.fn().mockResolvedValue(undefined)) => /** @type {any} */ ({
    state: {
      isGM: () => true, pins: new Map(), maps: new Map(), activeMapId: 'm1', addPin,
    },
  });

  it('adds with Cancel left and Add pin right', () => {
    showPinForm(makeMr(), 2, 3);
    const form = $('[data-pin-form]');
    expect(footerLabels(form)).toEqual(['Cancel', 'Add pin']);
    expect(form.querySelector('label[for="pin-label-input"]').textContent).toContain('Label');
    expect($('#pin-form-modal').textContent).toContain('Add pin');
  });

  it('shows a field error when the label is blank', async () => {
    const mr = makeMr();
    showPinForm(mr, 2, 3);
    fireEvent.submit($('[data-pin-form]'));
    await waitFor(() => expect($('#pin-label-input').getAttribute('aria-invalid')).toBe('true'));
    expect(mr.state.addPin).not.toHaveBeenCalled();
  });

  it('saves the label, colour and GM-only flag, then closes', async () => {
    const mr = makeMr();
    showPinForm(mr, 2, 3);
    $('#pin-label-input').value = 'Trapdoor';
    $('#pin-gm-only').checked = false;
    fireEvent.submit($('[data-pin-form]'));
    await waitFor(() => expect(mr.state.addPin).toHaveBeenCalled());
    expect(mr.state.addPin).toHaveBeenCalledWith(
      expect.objectContaining({ col: 2, row: 3, label: 'Trapdoor', gm_only: false }));
    await waitFor(() => expect($('#pin-form-modal')).toBeNull());
  });
});

describe('quick add token form', () => {
  const makeMr = (updateToken = vi.fn().mockResolvedValue(undefined)) => /** @type {any} */ ({
    state: {
      settings: { systemConfig: { attributes: [], token: {} } },
      tokens: new Map(), activeMapId: 'm1', widgetManager: { userId: '@gm:s' }, updateToken,
    },
  });

  it('adds with Cancel left and Add token right', () => {
    showAddTokenDialog(makeMr(), 1, 1);
    expect(footerLabels($('#add-token-form'))).toEqual(['Cancel', 'Add token']);
    expect($('#add-token-modal').textContent).toContain('Add token');
    expect($('#token-type').textContent).toContain('Player character');
  });

  it('shows a field error when the name is blank', async () => {
    const mr = makeMr();
    showAddTokenDialog(mr, 1, 1);
    fireEvent.submit($('#add-token-form'));
    await waitFor(() => expect($('#token-name').getAttribute('aria-invalid')).toBe('true'));
    expect(mr.state.updateToken).not.toHaveBeenCalled();
  });

  it('places the token and closes the dialog', async () => {
    const mr = makeMr();
    showAddTokenDialog(mr, 4, 5);
    $('#token-name').value = 'Goblin';
    fireEvent.submit($('#add-token-form'));
    await waitFor(() => expect(mr.state.updateToken).toHaveBeenCalled());
    expect(mr.state.updateToken.mock.calls[0][1]).toEqual(expect.objectContaining({ name: 'Goblin', col: 4, row: 5 }));
    await waitFor(() => expect($('#add-token-modal')).toBeNull());
  });
});
