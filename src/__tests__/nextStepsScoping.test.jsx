/**
 * The next-steps dismissal is per-user state. It shipped as one bare
 * flag, so two accounts sharing a browser shared one dismissal: a
 * player signing in after a GM dismissed it never saw their own
 * checklist. It is now keyed by user id.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { h } from 'preact';
import { NextSteps } from '../ui/NextSteps.jsx';
import { showNextStepsAgain, isNextStepsDismissed } from '../ui/next-steps-session.js';
import {
  mapsSignal, tokensSignal, charactersSignal, initiativeSignal, roomMembersSignal,
} from '../state/signals.js';

vi.mock('../ui/InvitePlayerModal.jsx', () => ({ showInvitePlayerModal: vi.fn() }));

function makeUi(userId) {
  return /** @type {any} */ ({
    state: {
      isGM: () => true,
      maps: new Map(), tokens: new Map(), characters: new Map(),
      initiative: { active: false, round: 0, current_index: 0, order: [] },
      roomMembers: [{ userId }],
    },
    widgetManager: { userId, roomId: '!r:hs' },
    openMapsPanel: vi.fn(),
  });
}

describe('next-steps dismissal is per user', () => {
  beforeEach(() => {
    localStorage.clear();
    showNextStepsAgain('@gm:hs');
    showNextStepsAgain('@bo:hs');
    mapsSignal.value = new Map();
    tokensSignal.value = new Map();
    charactersSignal.value = new Map();
    initiativeSignal.value = { active: false, round: 0, current_index: 0, order: [] };
    roomMembersSignal.value = [{ userId: '@gm:hs' }];
  });
  afterEach(cleanup);

  it('records the dismissal for the signed-in user only', () => {
    const { container } = render(h(NextSteps, { ui: makeUi('@gm:hs') }));
    fireEvent.click(container.querySelector('.next-steps__dismiss'));
    expect(isNextStepsDismissed('@gm:hs')).toBe(true);
    expect(isNextStepsDismissed('@bo:hs')).toBe(false);
  });

  it('leaves a second account its own checklist', () => {
    const first = render(h(NextSteps, { ui: makeUi('@gm:hs') }));
    fireEvent.click(first.container.querySelector('.next-steps__dismiss'));
    expect(first.container.querySelector('.next-steps')).toBeNull();
    cleanup();

    const second = render(h(NextSteps, { ui: makeUi('@bo:hs') }));
    expect(second.container.querySelector('.next-steps')).not.toBeNull();
  });

  it('still renders before anyone has dismissed anything', () => {
    const { container } = render(h(NextSteps, { ui: makeUi('@gm:hs') }));
    expect(container.querySelector('.next-steps')).not.toBeNull();
  });
});
