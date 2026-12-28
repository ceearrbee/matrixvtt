/**
 * AuthScreen login-flow discovery and rate-limit handling.
 *
 * The homeserver field is prefilled with https://matrix.org and most
 * users never edit it, so the flow probe must run on mount or the SSO
 * button never appears for the default server. Probe failures must
 * degrade softly (never hide a previously discovered SSO path, never
 * lock the password form), and a 429 on login must honor
 * retry_after_ms with a visible countdown instead of inviting an
 * instant retry loop.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { AuthScreen } from '../standalone/AuthScreen.jsx';

const SSO_AND_PASSWORD = [{ type: 'm.login.sso' }, { type: 'm.login.password' }];

function makeApp(overrides = {}) {
  return /** @type {any} */ ({
    resolvedHs: null,
    setLoginError: vi.fn(),
    getAuthErrorMessage: (err) => err?.friendly || err?.message || 'failed',
    startSSOLogin: vi.fn(),
    MatrixClient: Object.assign(function () {}, {
      discoverHomeserver: vi.fn().mockResolvedValue('https://matrix.org'),
      getLoginFlows: vi.fn().mockResolvedValue(SSO_AND_PASSWORD),
      login: vi.fn(),
      loginWithToken: vi.fn(),
    }),
    ...overrides,
  });
}

let root;
function mount(app, props = {}) {
  root = document.createElement('div');
  document.body.appendChild(root);
  // act runs the mount effect now; on its own timer it can miss flush() on a busy machine.
  act(() => render(h(AuthScreen, { app, onLogin: vi.fn(), ...props }), root));
  return root;
}

const flush = async () => {
  await new Promise((r) => setTimeout(r, 20));
  await Promise.resolve();
};

afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = null;
  }
  vi.useRealTimers();
});

describe('AuthScreen flow discovery', () => {
  it('shows the SSO button for the prefilled homeserver without any input event', async () => {
    const app = makeApp();
    mount(app);
    await flush();
    expect(root.querySelector('#sso-btn')).toBeTruthy();
    expect(app.MatrixClient.getLoginFlows).toHaveBeenCalled();
  });

  it('keeps the password form usable and offers a retry when the probe fails', async () => {
    const app = makeApp();
    app.MatrixClient.getLoginFlows.mockRejectedValueOnce(new Error('probe blip'));
    mount(app);
    await flush();

    expect(root.querySelector('#username').disabled).toBe(false);
    const hint = root.querySelector('#probe-failed-hint');
    expect(hint).toBeTruthy();
    expect(hint.textContent).toMatch(/sign-in methods/i);

    hint.querySelector('button').click();
    await flush();
    expect(root.querySelector('#probe-failed-hint')).toBeNull();
    expect(root.querySelector('#sso-btn')).toBeTruthy();
  });

  it('keeps a previously discovered SSO button when a later probe blips', async () => {
    const app = makeApp();
    mount(app);
    await flush();
    expect(root.querySelector('#sso-btn')).toBeTruthy();

    app.MatrixClient.getLoginFlows.mockRejectedValueOnce(new Error('blip'));
    const hs = root.querySelector('#hs-url');
    hs.value = 'https://matrix.org ';
    hs.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();

    expect(root.querySelector('#sso-btn')).toBeTruthy();
    expect(root.querySelector('#username').disabled).toBe(false);
  });
});

describe('AuthScreen SSO-only server', () => {
  const SSO_ONLY = [{ type: 'm.login.sso' }];
  const hiddenFields = () => root.querySelector('#username').closest('[hidden]')
    && root.querySelector('#password').closest('[hidden]');
  const submitButtons = () => [...root.querySelectorAll('button[type="submit"]')];

  it('hides the username and password fields and makes SSO the primary action', async () => {
    const app = makeApp();
    app.MatrixClient.getLoginFlows.mockResolvedValue(SSO_ONLY);
    mount(app);
    await flush();

    expect(hiddenFields()).toBeTruthy();
    const sso = root.querySelector('#sso-btn');
    expect(sso.classList.contains('btn-primary')).toBe(true);
    expect(submitButtons().map((b) => b.textContent)).not.toContain('Sign in');
    expect(root.querySelector('#sso-only-hint').textContent).toMatch(/single sign-on/i);
  });

  it('still takes an access token, and never asks for a username', async () => {
    const app = makeApp();
    app.MatrixClient.getLoginFlows.mockResolvedValue(SSO_ONLY);
    app.MatrixClient.loginWithToken.mockRejectedValue(new Error('stop here'));
    mount(app);
    await flush();

    const form = root.querySelector('#login-form');
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();
    const message = root.querySelector('#login-error').textContent;
    expect(message).not.toMatch(/username/i);
    expect(message).toMatch(/access token|SSO/i);

    root.querySelector('#access-token').value = 'syt_abc';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();
    expect(app.MatrixClient.loginWithToken).toHaveBeenCalledWith('https://matrix.org', 'syt_abc');
  });

  it('keeps the password form and a secondary SSO button when both are offered', async () => {
    mount(makeApp());
    await flush();

    expect(root.querySelector('#username').closest('[hidden]')).toBeNull();
    expect(root.querySelector('#password').closest('[hidden]')).toBeNull();
    expect(root.querySelector('#sso-btn').classList.contains('btn-primary')).toBe(false);
    expect(submitButtons().map((b) => b.textContent)).toContain('Sign in');
    expect(root.querySelector('#sso-only-hint')).toBeNull();
  });

  it('keeps the form usable when the probe fails', async () => {
    const app = makeApp();
    app.MatrixClient.getLoginFlows.mockRejectedValue(new Error('blip'));
    mount(app);
    await flush();

    expect(root.querySelector('#username').closest('[hidden]')).toBeNull();
    expect(submitButtons().map((b) => b.textContent)).toContain('Sign in');
  });
});

describe('AuthScreen server address wording', () => {
  it('labels the field Server address and names it that when it is empty', async () => {
    mount(makeApp());
    await flush();
    expect(root.querySelector('label[for="hs-url"]').textContent).toBe('Server address');

    root.querySelector('#hs-url').value = '';
    root.querySelector('#username').value = 'alice';
    root.querySelector('#password').value = 'pw';
    root.querySelector('#login-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();
    expect(root.querySelector('#login-error').textContent).toBe('Server address is required.');
  });
});

describe('AuthScreen login rate limit', () => {
  it('disables the submit button for retry_after_ms with a countdown', async () => {
    vi.useFakeTimers();
    const app = makeApp();
    const rateLimited = Object.assign(new Error('limited'), {
      errcode: 'M_LIMIT_EXCEEDED',
      data: { retry_after_ms: 3000 },
      friendly: 'Server rate limit reached.',
    });
    app.MatrixClient.login.mockRejectedValue(rateLimited);
    mount(app);
    await vi.advanceTimersByTimeAsync(20);

    root.querySelector('#username').value = 'alice';
    root.querySelector('#password').value = 'hunter2';
    root.querySelector('#login-form').dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await vi.advanceTimersByTimeAsync(20);

    const submit = root.querySelector('button[type="submit"]');
    expect(submit.disabled).toBe(true);
    expect(submit.textContent).toMatch(/try again in \d+s/i);

    await vi.advanceTimersByTimeAsync(3200);
    expect(submit.disabled).toBe(false);
    expect(submit.textContent).toMatch(/sign in/i);
  });
});

describe('create account entry', () => {
  it('swaps to the RegisterPanel and back to the sign-in form', async () => {
    const app = makeApp();
    /** @type {any} */ (app.MatrixClient).register = vi.fn().mockResolvedValue({
      done: false,
      uia: { session: 's', flows: [{ stages: ['m.login.dummy'] }], params: {} },
    });
    const el = mount(app);
    await flush();

    const toggle = el.querySelector('#show-register-btn');
    expect(toggle).not.toBeNull();
    toggle.click();
    await flush();
    expect(el.textContent).toContain('Create an account');
    expect(el.querySelector('#login-form')).toBeNull();

    el.querySelector('#register-back').click();
    await flush();
    expect(el.querySelector('#login-form')).not.toBeNull();
  });
});

describe('invite banner', () => {
  it('tells a player who followed an invite link what happens next', async () => {
    const el = mount(makeApp(), { invited: true });
    await flush();
    expect(el.querySelector('#invite-banner')).not.toBeNull();
    expect(el.textContent).toMatch(/invited to a MatrixVTT campaign/i);
    expect(el.querySelector('#show-register-btn')).not.toBeNull();
  });

  it('says the GM may need to approve the player instead of promising entry', async () => {
    const el = mount(makeApp(), { invited: true });
    await flush();
    const banner = el.querySelector('#invite-banner').textContent;
    expect(banner).toMatch(/GM .*approve/i);
    expect(banner).not.toMatch(/land in the game/i);
    expect(banner).toContain('use Create account below');
    expect(banner).not.toMatch(/Matrix account/);
  });

  it('stays out of the way for a normal sign-in', async () => {
    const el = mount(makeApp());
    await flush();
    expect(el.querySelector('#invite-banner')).toBeNull();
  });
});

describe('AuthScreen homeserver', () => {
  it('keeps the homeserver field and access token behind Advanced', async () => {
    mount(makeApp());
    await flush();
    const advanced = root.querySelector('details.auth-advanced');
    expect(advanced.open).toBe(false);
    expect(advanced.querySelector('#hs-url')).not.toBeNull();
    expect(advanced.querySelector('#access-token')).not.toBeNull();
  });

  it('signs a full Matrix ID in on its own server', async () => {
    const app = makeApp();
    app.MatrixClient.login.mockRejectedValue(new Error('stop here'));
    mount(app);
    await flush();
    app.MatrixClient.discoverHomeserver.mockClear();

    root.querySelector('#username').value = '@ana:example.org';
    root.querySelector('#password').value = 'hunter2';
    root.querySelector('#login-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();

    expect(app.MatrixClient.discoverHomeserver).toHaveBeenCalledWith('https://example.org');
  });

  it('resolves the homeserver from a full Matrix ID before starting SSO', async () => {
    const app = makeApp();
    mount(app);
    await flush();
    app.MatrixClient.discoverHomeserver.mockResolvedValueOnce('https://hs.other.org');

    root.querySelector('#username').value = '@alice:other.org';
    root.querySelector('#sso-btn').click();
    await flush();

    expect(app.MatrixClient.discoverHomeserver).toHaveBeenCalledWith('https://other.org');
    expect(app.resolvedHs).toBe('https://hs.other.org');
    expect(app.startSSOLogin).toHaveBeenCalledTimes(1);
  });

  it('names the server under Advanced and nowhere on the plain form', async () => {
    const app = makeApp();
    mount(app);
    await flush();

    expect(root.querySelector('#username').placeholder).toBe('');
    const hint = root.querySelector('details.auth-advanced #login-server-hint');
    expect(hint).not.toBeNull();
    expect(hint.textContent).toContain('matrix.org');

    const userInput = root.querySelector('#username');
    userInput.value = '@alice:other.org';
    userInput.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    expect(hint.textContent).toContain('other.org');
  });
});
