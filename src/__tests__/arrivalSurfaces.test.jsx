// A new arrival can owe the user a privacy notice, the Next steps row and
// a tour offer. The shell shows one at a time, in that order, after the
// setup invite modal.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import { h } from 'preact';
import { ArrivalSurfaces } from '../ui/ArrivalSurfaces.jsx';
import { setupInviteOpenSignal } from '../ui/arrival-queue.js';
import { requestTourOffer, tourStepsSignal, tourOfferSignal } from '../ui/tour/tour-state.js';
import { showNextStepsAgain } from '../ui/next-steps-session.js';
import {
  mapsSignal, tokensSignal, charactersSignal, initiativeSignal, roomMembersSignal, roomAccessSignal,
} from '../state/signals.js';
import { resetUiSignals } from '../state/ui-signals.js';

vi.mock('../ui/InvitePlayerModal.jsx', () => ({ showInvitePlayerModal: vi.fn() }));
vi.mock('../utils/room-snapshot-probe.js', () => ({ probeRoomSnapshotState: async () => 'absent' }));

const ROOM = '!r:hs';

function makeUi({ isGM = true, userId = '@gm:hs', maps = new Map() } = {}) {
  return /** @type {any} */ ({
    state: {
      isGM: () => isGM,
      maps, tokens: new Map(), characters: new Map(),
      initiative: { active: false, order: [] },
      roomMembers: [{ userId }],
      yjs: { settingsMap: { size: 3 } },
    },
    widgetManager: { userId, roomId: ROOM, getApi: () => ({}) },
    openMapsPanel: vi.fn(),
  });
}

const shown = (c) => ({
  privacy: !!c.querySelector('.room-notice'),
  nextSteps: !!c.querySelector('.next-steps'),
  tour: !!c.querySelector('.tour-offer'),
});
const click = (c, name) => fireEvent.click(
  [...c.querySelectorAll('button')].find((b) => b.textContent.trim() === name),
);

beforeEach(() => {
  localStorage.clear();
  resetUiSignals();
  showNextStepsAgain('@gm:hs');
  showNextStepsAgain('@pl:hs');
  setupInviteOpenSignal.value = false;
  tourStepsSignal.value = null;
  tourOfferSignal.value = null;
  mapsSignal.value = new Map();
  tokensSignal.value = new Map();
  charactersSignal.value = new Map();
  initiativeSignal.value = { active: false, round: 0, current_index: 0, order: [] };
  roomMembersSignal.value = [{ userId: '@gm:hs' }];
  roomAccessSignal.value = { encrypted: false, joinRule: 'invite' };
});
afterEach(cleanup);

describe('one arrival surface at a time', () => {
  it('a new GM sees the privacy notice, then Next steps, then the tour offer', () => {
    const ui = makeUi();
    requestTourOffer(ROOM);
    const { container } = render(h(ArrivalSurfaces, { ui }));
    expect(shown(container)).toEqual({ privacy: true, nextSteps: false, tour: false });

    click(container, 'Got it');
    expect(shown(container)).toEqual({ privacy: false, nextSteps: true, tour: false });

    click(container, 'Dismiss');
    expect(shown(container)).toEqual({ privacy: false, nextSteps: false, tour: true });

    click(container, 'Not now');
    expect(shown(container)).toEqual({ privacy: false, nextSteps: false, tour: false });
  });

  it('shows nothing while the setup invite modal is open', () => {
    const ui = makeUi();
    requestTourOffer(ROOM);
    setupInviteOpenSignal.value = true;
    const { container } = render(h(ArrivalSurfaces, { ui }));
    expect(shown(container)).toEqual({ privacy: false, nextSteps: false, tour: false });

    act(() => { setupInviteOpenSignal.value = false; });
    expect(shown(container)).toEqual({ privacy: true, nextSteps: false, tour: false });
  });

  it('offers the tour in place of Next steps once the first chip is done', () => {
    const ui = makeUi();
    localStorage.setItem(`vtt:readable-notice-seen:${ROOM}::@gm:hs`, '1');
    requestTourOffer(ROOM);
    const { container } = render(h(ArrivalSurfaces, { ui }));
    expect(shown(container)).toEqual({ privacy: false, nextSteps: true, tour: false });

    const maps = new Map([['m1', { id: 'm1', image_url: 'mxc://hs/cave' }]]);
    ui.state.maps = maps;
    act(() => { mapsSignal.value = maps; });
    expect(shown(container)).toEqual({ privacy: false, nextSteps: false, tour: true });

    click(container, 'Not now');
    expect(shown(container)).toEqual({ privacy: false, nextSteps: true, tour: false });
  });

  it('a player sees the notice, then the claim chip, then the tour offer', () => {
    const ui = makeUi({ isGM: false, userId: '@pl:hs' });
    const { container } = render(h(ArrivalSurfaces, { ui }));
    expect(shown(container)).toEqual({ privacy: true, nextSteps: false, tour: false });

    click(container, 'Got it');
    expect(shown(container)).toEqual({ privacy: false, nextSteps: true, tour: false });

    click(container, 'Dismiss');
    expect(shown(container)).toEqual({ privacy: false, nextSteps: false, tour: true });
  });

  it('a plain-chat room asks nothing beyond the notice and the Next steps note', () => {
    const ui = makeUi({ isGM: false, userId: '@pl:hs' });
    ui.state.yjs = { settingsMap: new Map() };
    const { container } = render(h(ArrivalSurfaces, { ui }));
    click(container, 'Got it');
    expect(shown(container).tour).toBe(false);
  });
});
