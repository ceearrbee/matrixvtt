// A GM hears about a join request when it arrives, and the Party tab, where
// requests are approved, shows how many are waiting.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { pendingKnocksSignal } from '../state/signals.js';
import { watchKnocks } from '../ui/notify/knock-notice.js';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import { RightCompanion } from '../ui/RightCompanion.jsx';
import { registerStateEffects } from '../ui/state-effects.js';
import { activeTabSignal, lookSignal } from '../state/ui-signals.js';
import { LOOKS } from '../utils/ui-constants.js';
import { TABS } from '../utils/constants.js';

function makeUi({ isGM = true } = {}) {
  return { state: { isGM: () => isGM }, _toast: vi.fn() };
}

let dispose = () => {};
beforeEach(() => { pendingKnocksSignal.value = []; lookSignal.value = LOOKS.CLASSIC; });
afterEach(() => { dispose(); cleanup(); });

describe('join request notice', () => {
  it('tells the GM who asked to join and where to approve', () => {
    const ui = makeUi();
    dispose = watchKnocks(ui);
    pendingKnocksSignal.value = [{ userId: '@ana:hs', displayname: 'Ana', reason: '' }];
    expect(ui._toast).toHaveBeenCalledTimes(1);
    expect(ui._toast.mock.calls[0][0]).toMatch(/Ana asked to join/);
    expect(ui._toast.mock.calls[0][0]).toMatch(/Party/);
  });

  it('announces each request once, including ones already waiting at load', () => {
    pendingKnocksSignal.value = [{ userId: '@ana:hs', displayname: '' }];
    const ui = makeUi();
    dispose = watchKnocks(ui);
    expect(ui._toast).toHaveBeenCalledTimes(1);
    expect(ui._toast.mock.calls[0][0]).toMatch(/ana asked to join/);
    pendingKnocksSignal.value = [{ userId: '@ana:hs', displayname: '' }, { userId: '@bo:hs', displayname: 'Bo' }];
    expect(ui._toast).toHaveBeenCalledTimes(2);
  });

  it('names People in Table, which has no Party tab', () => {
    lookSignal.value = LOOKS.TABLE;
    const ui = makeUi();
    dispose = watchKnocks(ui);
    pendingKnocksSignal.value = [{ userId: '@ana:hs', displayname: 'Ana' }];
    expect(ui._toast.mock.calls[0][0]).toBe('Ana asked to join. Let them in from People.');
  });

  it('stays quiet for players', () => {
    const ui = makeUi({ isGM: false });
    dispose = watchKnocks(ui);
    pendingKnocksSignal.value = [{ userId: '@ana:hs', displayname: 'Ana' }];
    expect(ui._toast).not.toHaveBeenCalled();
  });
});

describe('wiring', () => {
  it('runs as one of the app state effects', () => {
    const ui = /** @type {any} */ ({
      ...makeUi(),
      _syncDisplayName: vi.fn(),
      state: { isGM: () => true, initiative: { order: [] }, settings: {}, characters: new Map() },
    });
    dispose = registerStateEffects(ui);
    pendingKnocksSignal.value = [{ userId: '@ana:hs', displayname: 'Ana' }];
    expect(ui._toast).toHaveBeenCalledWith(expect.stringMatching(/Ana asked to join/), 'info');
  });
});

describe('Party tab badge', () => {
  function companionUi(isGM) {
    return /** @type {any} */ ({
      state: {
        isGM: () => isGM, characters: new Map(), npcs: new Map(), tokens: new Map(), items: new Map(),
        settings: { systemConfig: {} }, initiative: { active: false, order: [] },
        pendingKnocks: pendingKnocksSignal.value, roomMembers: [],
        getCurrentCharacter: () => null,
      },
      switchTab: () => {},
    });
  }

  it('counts waiting join requests for the GM', () => {
    activeTabSignal.value = TABS.NPC;
    pendingKnocksSignal.value = [{ userId: '@ana:hs' }, { userId: '@bo:hs' }];
    const { container } = render(h(RightCompanion, { ui: companionUi(true) }));
    const party = container.querySelector(`.ctab[data-tab="${TABS.PARTY}"]`);
    expect(party.querySelector('.ctab__badge')?.textContent).toBe('2');
    expect(party.getAttribute('aria-label')).toMatch(/\(2\)/);
  });

  it('shows no badge to players', () => {
    activeTabSignal.value = TABS.NPC;
    pendingKnocksSignal.value = [{ userId: '@ana:hs' }];
    const { container } = render(h(RightCompanion, { ui: companionUi(false) }));
    expect(container.querySelector(`.ctab[data-tab="${TABS.PARTY}"] .ctab__badge`)).toBeNull();
  });
});
