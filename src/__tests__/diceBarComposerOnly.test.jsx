/** DiceBar with `dice: false` keeps the message box and drops every dice and turn control. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';

vi.mock('../ui/composer/ChatCluster.jsx', () => ({
  ChatCluster: (p) => h('div', { 'data-stub': 'chat', 'data-extras': String(!!p.extras) }),
}));
const { DiceBar } = await import('../ui/DiceBar.jsx');

const ui = /** @type {any} */ ({
  state: { isGM: () => true, settings: { systemConfig: { dice: { check: '1d20' } } } }, widgetManager: { isAppClient: true },
});
afterEach(cleanup);

describe('DiceBar', () => {
  it('is only the composer without dice', () => {
    const { container } = render(h(DiceBar, { ui, dice: false }));
    expect(container.querySelector('.dice-bar').children).toHaveLength(1);
    expect(container.querySelector('[data-stub="chat"]').dataset.extras).toBe('false');
  });

  it('keeps its dice by default', () => {
    const { container } = render(h(DiceBar, { ui }));
    expect(container.querySelector('[data-dice-strip-toggle]')).not.toBeNull();
  });
});
