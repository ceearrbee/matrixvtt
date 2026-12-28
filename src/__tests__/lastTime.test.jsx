/** The GM writes what happened last time. Each person sees it once, and the menu keeps it. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/preact';
import { ArrivalSurfaces } from '../ui/ArrivalSurfaces.jsx';
import { RecapForm } from '../ui/recap/RecapModals.jsx';
import { recapOf } from '../ui/recap/recap.js';
import { ARRIVAL, pickArrival } from '../ui/arrival-queue.js';
import { buildGlobalMenuItems } from '../ui/global-menu-items.js';
import { settingsSignal } from '../state/signals.js';
import { resetUiSignals } from '../state/ui-signals.js';

vi.mock('../utils/room-snapshot-probe.js', () => ({ probeRoomSnapshotState: async () => 'absent' }));

const ROOM = '!r:hs';
const PLAYER = '@pat:hs';
const SEEN = `vtt:recap-seen:${ROOM}::${PLAYER}`;
const recap = (text, at = 1) => ({ name: 'Camp', recap: { text, at } });

function makeUi({ isGM = false } = {}) {
  return /** @type {any} */ ({
    state: {
      isGM: () => isGM,
      get settings() { return settingsSignal.value; },
      maps: new Map(), tokens: new Map(), characters: new Map(), roomMembers: [],
      initiative: { active: false, order: [] }, yjs: { settingsMap: { size: 1 } },
      updateSettings: vi.fn(async (next) => { settingsSignal.value = next; }),
    },
    widgetManager: { userId: PLAYER, roomId: ROOM, getApi: () => ({}) },
  });
}
const paper = () => screen.queryByRole('region', { name: 'Last time' });
const gotIt = () => fireEvent.click(screen.getByRole('button', { name: 'Got it' }));

beforeEach(() => {
  localStorage.clear();
  resetUiSignals();
  localStorage.setItem(`vtt:readable-notice-seen:${ROOM}::${PLAYER}`, '1');
  localStorage.setItem(`vtt:tour-seen::${PLAYER}`, '1');
  settingsSignal.value = /** @type {any} */ (recap('The bridge fell.'));
});
afterEach(cleanup);

describe('the paper', () => {
  it('shows once, stays away on the next visit, and shows again after an edit', () => {
    const ui = makeUi();
    const first = render(h(ArrivalSurfaces, { ui }));
    expect(paper().textContent).toContain('The bridge fell.');
    gotIt();
    expect(paper()).toBeNull();
    first.unmount();

    render(h(ArrivalSurfaces, { ui }));
    expect(paper()).toBeNull();
    act(() => { settingsSignal.value = /** @type {any} */ (recap('The bridge fell. Mara swam.', 2)); });
    expect(paper().textContent).toContain('Mara swam.');
  });

  it('waits for the privacy notice and for the character picker', () => {
    localStorage.removeItem(`vtt:readable-notice-seen:${ROOM}::${PLAYER}`);
    const ui = makeUi();
    const { rerender } = render(h(ArrivalSurfaces, { ui, recap: false }));
    expect(paper()).toBeNull();
    gotIt();
    expect(paper()).toBeNull();
    rerender(h(ArrivalSurfaces, { ui, recap: true }));
    expect(paper()).not.toBeNull();
  });

  it('comes before the tour offer', () => {
    const pending = { inviteOpen: false, privacy: false, nextSteps: true, nextStepsStarted: true, tour: true };
    expect(pickArrival({ ...pending, recap: true })).toBe(ARRIVAL.RECAP);
    expect(pickArrival({ ...pending, recap: true, privacy: true })).toBe(ARRIVAL.PRIVACY);
  });

  it('is absent without text, also when an imported file holds something else', () => {
    expect(recapOf({})).toBeNull();
    expect(recapOf(recap(''))).toBeNull();
    expect(recapOf(recap(/** @type {any} */ ({ a: 1 })))).toBeNull();
  });
});

describe('writing it', () => {
  const write = (ui, text, close = vi.fn()) => {
    const { container } = render(h(RecapForm, { ui, close }));
    const box = /** @type {HTMLTextAreaElement} */ (screen.getByLabelText('What happened'));
    const before = box.value;
    fireEvent.input(box, { target: { value: text } });
    fireEvent.submit(container.querySelector('form'));
    return { before, close };
  };

  it('starts from the current text, keeps the other settings, and counts as read by the GM', async () => {
    const ui = makeUi({ isGM: true });
    const { before, close } = write(ui, ' Mara swam. ');
    expect(before).toBe('The bridge fell.');
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(settingsSignal.value).toEqual({ name: 'Camp', recap: { text: 'Mara swam.', at: expect.any(Number) } });
    expect(localStorage.getItem(SEEN)).toBe(String(/** @type {any} */ (settingsSignal.value).recap.at));
  });

  it('writes nothing when the text is the same, so nobody sees it twice', async () => {
    const ui = makeUi({ isGM: true });
    const { close } = write(ui, 'The bridge fell.');
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(ui.state.updateSettings).not.toHaveBeenCalled();
  });

  it('takes the paper away when the box is empty', async () => {
    const ui = makeUi({ isGM: true });
    const { close } = write(ui, '');
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(recapOf(settingsSignal.value)).toBeNull();
  });
});

describe('the menu', () => {
  const labels = (isGM) => buildGlobalMenuItems(makeUi({ isGM }), { isGM, canLeave: false }).map((i) => i.label);

  it('keeps Last time for everyone, and lets only the GM write', () => {
    expect(labels(false)).toContain('Last time');
    expect(labels(false)).not.toContain('Write what happened');
    expect(labels(true)).toEqual(expect.arrayContaining(['Last time', 'Write what happened']));
  });

  it('has no Last time before the GM wrote one', () => {
    settingsSignal.value = /** @type {any} */ ({ name: 'Camp' });
    expect(labels(true)).not.toContain('Last time');
  });
});
