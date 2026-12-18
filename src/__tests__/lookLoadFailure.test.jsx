/** A missing Table chunk leaves the user on Classic with a message. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, waitFor } from '@testing-library/preact';

vi.mock('../utils/logger.js', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));
vi.mock('../ui/useKeyboardShortcuts.js', () => ({ useKeyboardShortcuts: () => {} }));
vi.mock('../ui/ClassicShell.jsx', () => ({ ClassicShell: () => h('div', { 'data-shell': 'conversation' }) }));
vi.mock('../ui/table/TableShell.jsx', () => { throw new TypeError('Failed to fetch dynamically imported module'); });

const { App } = await import('../ui/App.jsx');
const { lookSignal } = await import('../state/ui-signals.js');
const { LOOKS } = await import('../utils/ui-constants.js');
const { VTT_EVENTS } = await import('../utils/constants.js');

afterEach(() => { cleanup(); lookSignal.value = LOOKS.CLASSIC; });

describe('Table look load failure', () => {
  it('stays on Classic and says so once', async () => {
    const onError = vi.fn();
    window.addEventListener(VTT_EVENTS.ERROR, onError);
    lookSignal.value = LOOKS.TABLE;
    const { container } = render(h(App, { ui: {} }));
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    window.removeEventListener(VTT_EVENTS.ERROR, onError);
    expect(onError.mock.calls[0][0].detail.message).toMatch(/^Could not load Table look\./);
    expect(container.querySelector('[data-shell="conversation"]')).not.toBeNull();
  });
});
