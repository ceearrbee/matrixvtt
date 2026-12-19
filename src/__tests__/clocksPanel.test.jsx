/**
 * ClocksPanel (GM) and ClockList (what players see).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, h } from 'preact';
import { act } from 'preact/test-utils';
import { clocksSignal } from '../state/signals.js';
import { ClocksPanel } from '../ui/gm/panels/ClocksPanel.jsx';
import { ClockList } from '../ui/clocks/ClockList.jsx';
import { LOG_KINDS } from '../utils/constants.js';
import { saveToLibrary } from '../ui/library/save-to-library.js';

vi.mock('../ui/library/save-to-library.js', () => ({
  libraryAvailable: (ui) => !!ui?.widgetManager?.isAppClient,
  saveToLibrary: vi.fn(),
}));

const doom = { id: 'clock-1', name: 'Doom', segments: 6, filled: 3, gm_only: false };
const secret = { id: 'clock-2', name: 'Plot', segments: 4, filled: 1, gm_only: true };

function makeUi(clocks) {
  clocksSignal.value = clocks;
  return {
    state: {
      isGM: () => true,
      clocks,
      addClock: vi.fn().mockResolvedValue(undefined),
      updateClock: vi.fn().mockResolvedValue(undefined),
      removeClock: vi.fn().mockResolvedValue(undefined),
      tickClock: vi.fn().mockResolvedValue(null),
    },
    _log: vi.fn(),
    _toast: vi.fn(),
  };
}

describe('<ClocksPanel>', () => {
  let host;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(() => {
    render(null, host);
    host.remove();
    clocksSignal.value = new Map();
  });

  const mount = async (ui) => { await act(() => render(h(ClocksPanel, { ui }), host)); };
  const click = async (el) => { await act(() => el.click()); };

  it('shows an empty state', async () => {
    await mount(makeUi(new Map()));
    expect(host.textContent).toMatch(/no clocks yet/i);
  });

  it('labels each clock face with its name and count', async () => {
    await mount(makeUi(new Map([[doom.id, doom], [secret.id, secret]])));
    expect(host.querySelector('svg[aria-label="Doom: 3 of 6"]')).not.toBeNull();
    expect(host.querySelector('svg[aria-label="Plot: 1 of 4"]')).not.toBeNull();
  });

  it('ticks forward and back through the writer', async () => {
    const ui = makeUi(new Map([[doom.id, doom]]));
    await mount(ui);
    await click(host.querySelector('[aria-label="Fill one segment of Doom"]'));
    await click(host.querySelector('[aria-label="Empty one segment of Doom"]'));
    expect(ui.state.tickClock).toHaveBeenNthCalledWith(1, 'clock-1', 1);
    expect(ui.state.tickClock).toHaveBeenNthCalledWith(2, 'clock-1', -1);
  });

  it('logs one scene line per tick that changed something', async () => {
    const ui = makeUi(new Map([[doom.id, doom]]));
    ui.state.tickClock.mockResolvedValue({ ...doom, filled: 4 });
    await mount(ui);
    await click(host.querySelector('[aria-label="Fill one segment of Doom"]'));
    expect(ui._log).toHaveBeenCalledTimes(1);
    expect(ui._log.mock.calls[0][0]).toBe(LOG_KINDS.SCENE);
    expect(ui._log.mock.calls[0][1]).toMatch(/Doom.*4 of 6/);
    expect(ui._toast).not.toHaveBeenCalled();
  });

  it('logs nothing when the clock did not move', async () => {
    const ui = makeUi(new Map([[doom.id, doom]]));
    await mount(ui);
    await click(host.querySelector('[aria-label="Fill one segment of Doom"]'));
    expect(ui._log).not.toHaveBeenCalled();
  });

  it('toasts when a clock fills', async () => {
    const ui = makeUi(new Map([[doom.id, doom]]));
    ui.state.tickClock.mockResolvedValue({ ...doom, filled: 6 });
    await mount(ui);
    await click(host.querySelector('[aria-label="Fill one segment of Doom"]'));
    expect(ui._toast).toHaveBeenCalledWith('Doom is full', 'warn');
  });

  it('adds a hidden clock from the form', async () => {
    const ui = makeUi(new Map());
    await mount(ui);
    const name = host.querySelector('input[name="name"]');
    name.value = 'Siege';
    host.querySelector('select[name="segments"]').value = '8';
    await act(() => host.querySelector('form[data-clock-add]').dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })));
    await vi.waitFor(() => expect(ui.state.addClock).toHaveBeenCalled());
    expect(ui.state.addClock).toHaveBeenCalledWith(
      { id: 'clock-1', name: 'Siege', segments: 8, filled: 0, gm_only: true });
  });

  it('does not add a clock without a name', async () => {
    const ui = makeUi(new Map());
    await mount(ui);
    await act(() => host.querySelector('form[data-clock-add]').dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })));
    expect(ui.state.addClock).not.toHaveBeenCalled();
  });

  it('renames on change', async () => {
    const ui = makeUi(new Map([[doom.id, doom]]));
    await mount(ui);
    const input = host.querySelector('input[aria-label="Name of clock Doom"]');
    input.value = 'Dawn';
    await act(() => input.dispatchEvent(new Event('change', { bubbles: true })));
    expect(ui.state.updateClock).toHaveBeenCalledWith('clock-1', { name: 'Dawn' });
  });

  it('toggles visibility to players', async () => {
    const ui = makeUi(new Map([[secret.id, secret]]));
    await mount(ui);
    const box = host.querySelector('input[aria-label="Show Plot to players"]');
    expect(box.checked).toBe(false);
    await click(box);
    expect(ui.state.updateClock).toHaveBeenCalledWith('clock-2', { gm_only: false });
  });

  it('offers no library button where there is no library', async () => {
    await mount(makeUi(new Map([[doom.id, doom]])));
    expect(host.querySelector('[data-save-to-library]')).toBeNull();
  });

  it('saves a clock to the library', async () => {
    const ui = { ...makeUi(new Map([[doom.id, doom]])), widgetManager: { isAppClient: true } };
    await mount(ui);
    await click(host.querySelector('[aria-label="Save Doom to your library"]'));
    expect(saveToLibrary).toHaveBeenCalledWith(ui, 'clock', doom, null);
  });

  it('deletes a clock', async () => {
    const ui = makeUi(new Map([[doom.id, doom]]));
    await mount(ui);
    await click(host.querySelector('[aria-label="Delete clock Doom"]'));
    expect(ui.state.removeClock).toHaveBeenCalledWith('clock-1');
  });
});

describe('<ClockList>', () => {
  let host;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(() => {
    render(null, host);
    host.remove();
    clocksSignal.value = new Map();
  });

  it('lists only clocks shown to players, read only', async () => {
    clocksSignal.value = new Map([[doom.id, doom], [secret.id, secret]]);
    await act(() => render(h(ClockList, {}), host));
    expect(host.querySelector('svg[aria-label="Doom: 3 of 6"]')).not.toBeNull();
    expect(host.textContent).not.toContain('Plot');
    expect(host.querySelector('button, input')).toBeNull();
  });

  it('renders nothing when no clock is shown', async () => {
    clocksSignal.value = new Map([[secret.id, secret]]);
    await act(() => render(h(ClockList, {}), host));
    expect(host.innerHTML).toBe('');
  });
});
