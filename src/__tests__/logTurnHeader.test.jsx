/**
 * LogTurnHeader: the heading above one combat turn. The name comes from
 * the room's tokens at render time and goes in as text.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import { LogTurnHeader } from '../ui/LogTurnHeader.jsx';

afterEach(cleanup);

const uiWith = (tokens) => /** @type {any} */ ({ state: { tokens: new Map(tokens) } });
const header = (block, ui) => render(h(LogTurnHeader, { block, ui })).container.querySelector('h3');

describe('LogTurnHeader', () => {
  it('names the round and whose turn it is', () => {
    const el = header({ round: 2, turnTokenId: 'aria' }, uiWith([['aria', { name: 'Aria' }]]));
    expect(el.querySelector('.log-turn-header__round').textContent).toBe('Round 2');
    expect(el.querySelector('.log-turn-header__name').textContent).toBe("Aria's turn");
    expect(el.textContent).toBe("Round 2 Aria's turn");
    expect(el.getAttribute('data-turn-token-id')).toBe('aria');
  });

  it('shows only the round when the token is gone from the room', () => {
    const el = header({ round: 3, turnTokenId: 'missing' }, uiWith([]));
    expect(el.textContent).toBe('Round 3');
    expect(el.querySelector('.log-turn-header__name')).toBeNull();
  });

  it('counts round 0 as a round', () => {
    expect(header({ round: 0, turnTokenId: null }, uiWith([])).textContent).toBe('Round 0');
  });

  it('shows only the name when no round was recorded', () => {
    const el = header({ round: null, turnTokenId: 'aria' }, uiWith([['aria', { name: 'Aria' }]]));
    expect(el.textContent).toBe("Aria's turn");
  });

  it('falls back to Turn with no round and no name', () => {
    const el = header({ round: null, turnTokenId: null }, uiWith([]));
    expect(el.textContent).toBe('Turn');
    expect(el.hasAttribute('data-turn-token-id')).toBe(false);
  });

  it('renders a token name as text, never as markup', () => {
    const el = header({ round: 1, turnTokenId: 'evil' }, uiWith([['evil', { name: '<img src=x onerror=alert(1)>' }]]));
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('survives a ui with no state', () => {
    const el = header({ round: 1, turnTokenId: 'aria' }, /** @type {any} */ ({}));
    expect(el.textContent).toBe('Round 1');
  });
});
