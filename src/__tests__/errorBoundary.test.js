/**
 * The ErrorBoundary wraps the standalone shell so an uncaught render
 * throw doesn't leave the user staring at a blank page with no path
 * back. Without it, a single bug anywhere in the screen tree blanks
 * the entire app and the only recovery is a hard reload of an
 * unknown stale state.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { h } from 'preact';
import { render, screen } from '@testing-library/preact';
import { ErrorBoundary } from '../ui/ErrorBoundary.jsx';

function ThrowingChild({ message = 'kaboom' }) {
  throw new Error(message);
}

beforeEach(() => {
  document.body.innerHTML = '';
  // Silence the logger.error spam from the boundary's componentDidCatch.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('ErrorBoundary', () => {
  it('renders its children when nothing throws', () => {
    render(h(ErrorBoundary, null, h('div', { 'data-testid': 'ok' }, 'fine')));
    expect(screen.getByTestId('ok')).toBeTruthy();
  });

  it('catches a render error and shows the recovery card', () => {
    render(h(ErrorBoundary, null, h(ThrowingChild, { message: 'split happened' })));
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText(/something went wrong/i)).toBeTruthy();
    // The error message is surfaced for bug-report copy/paste.
    expect(screen.getByText(/split happened/)).toBeTruthy();
  });

  it('shows Reload + Reset buttons inside the recovery card', () => {
    render(h(ErrorBoundary, null, h(ThrowingChild)));
    expect(screen.getByRole('button', { name: /^reload$/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /sign out and reload/i })).toBeTruthy();
  });
});

describe('ErrorBoundary sign out and reload', () => {
  it('signs out without wiping unsent edits, private notes or preferences', async () => {
    const { saveAuthSession, loadAuthSession, saveActiveRoom, loadActiveRoom } = await import('../standalone/sessionStore.js');
    const { fireEvent } = await import('@testing-library/preact');
    const reload = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, reload });
    localStorage.clear();
    saveAuthSession({ homeserver: 'https://hs', accessToken: 't', userId: '@u:hs' });
    saveActiveRoom({ roomId: '!r:hs' });
    localStorage.setItem('vtt:yjs-pending:!r:hs::@u:hs', '["update"]');
    localStorage.setItem('mxvtt:private-notes:@u:hs:!r:hs', '{"c1":"secret"}');
    localStorage.setItem('vtt:accessibility', '{"theme":"light"}');

    render(h(ErrorBoundary, null, h(ThrowingChild)));
    fireEvent.click(screen.getByRole('button', { name: /sign out and reload/i }));

    expect(loadAuthSession()).toBeNull();
    expect(loadActiveRoom()).toBeNull();
    expect(localStorage.getItem('vtt:yjs-pending:!r:hs::@u:hs')).toBe('["update"]');
    expect(localStorage.getItem('mxvtt:private-notes:@u:hs:!r:hs')).toBe('{"c1":"secret"}');
    expect(localStorage.getItem('vtt:accessibility')).toBe('{"theme":"light"}');
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
