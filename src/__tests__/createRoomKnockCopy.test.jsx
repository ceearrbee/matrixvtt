/**
 * The join checkbox on the create form says what each state does. Room
 * creation maps it to a join rule: checked is `knock` (the invite link
 * lets a player ask, the GM approves), unchecked is the private-chat
 * default `invite` (only players the GM invites by Matrix ID can join).
 * Unchecked never lets anyone in without the GM, so the copy must not
 * promise that.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/preact';
import { h } from 'preact';
import { DiscoveryScreen } from '../standalone/DiscoveryScreen.jsx';

function makeApp() {
  return /** @type {any} */ ({
    auth: { userId: '@gm:hs' },
    setError: () => {},
    loadDiscovery: async () => {},
    handleCreateRoom: () => {},
  });
}

describe('create-room join approval checkbox', () => {
  afterEach(cleanup);

  it('is labelled in plain words and starts checked', () => {
    const { container } = render(h(DiscoveryScreen, { app: makeApp() }));
    const box = /** @type {HTMLInputElement} */ (container.querySelector('#create-room-knock'));
    expect(box.checked).toBe(true);
    expect(box.closest('label').textContent).toBe('Players can ask to join with the invite link');
  });

  it('describes both states and is wired to the box for screen readers', () => {
    const { container } = render(h(DiscoveryScreen, { app: makeApp() }));
    const box = container.querySelector('#create-room-knock');
    const help = container.querySelector(`#${box.getAttribute('aria-describedby')}`);
    expect(help.textContent).toMatch(/you see each request and choose who gets in/i);
    expect(help.textContent).toMatch(/turn this off.*only players you invite/i);
    expect(help.textContent).not.toMatch(/straight away|without asking/i);
  });
});
