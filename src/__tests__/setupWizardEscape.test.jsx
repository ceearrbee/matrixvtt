/**
 * SetupWizard escape hatch - a user who reached the wizard accidentally
 * (e.g. a stale _forceWizard flake) must always have a non-destructive
 * way out, in BOTH runtime modes. Previously the only exit in widget
 * mode was Blank Campaign (which destroys room state), and ESC/backdrop
 * dispatched LEAVE_ROOM - kicking the user out of the room entirely.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent } from '@testing-library/preact';
import { renderSetupWizard, closeSetupWizard } from '../ui/SetupWizard.jsx';
import { VTT_EVENTS } from '../utils/constants.js';
import { confirm } from '../ui/confirm-dialogs.jsx';

class FakeState {
  static getGameSystemPresets() {
    return { dnd5e: { name: 'D&D 5e' } };
  }
}

function makeUi({ isAppClient = false } = {}) {
  const state = Object.assign(new FakeState(), {
    tokens: new Map(), characters: new Map(), npcs: new Map(),
    items: new Map(), spells: new Map(), handouts: new Map(),
    tables: new Map(), maps: new Map(), walls: new Map(),
    templates: new Map(), pins: new Map(), lights: new Map(),
    pages: new Map(), drawings: [],
  });
  return {
    state,
    _forceWizard: true,
    widgetManager: { userId: '@u:hs', roomId: '!r:hs', isAppClient },
    showPlayerWelcome: vi.fn(),
    isTutorialCompleted: () => true,
  };
}

function collectLeaves() {
  const events = [];
  const handler = () => events.push(true);
  window.addEventListener(VTT_EVENTS.LEAVE_ROOM, handler);
  return { events, cleanup: () => window.removeEventListener(VTT_EVENTS.LEAVE_ROOM, handler) };
}

beforeEach(() => { document.body.innerHTML = ''; });
afterEach(() => { closeSetupWizard(); });

describe('SetupWizard escape hatch', () => {
  it('renders "Keep as chat room" in widget mode on an empty room', () => {
    renderSetupWizard(makeUi({ isAppClient: false }));
    expect(document.querySelector('[data-wizard-open-room]').textContent).toBe('Keep as chat room');
  });

  it('clicking it closes the wizard, clears _forceWizard, and never leaves the room', () => {
    const ui = makeUi();
    const leaves = collectLeaves();
    renderSetupWizard(ui);

    fireEvent.click(document.querySelector('[data-wizard-open-room]'));

    leaves.cleanup();
    expect(leaves.events).toHaveLength(0);
    expect(ui._forceWizard).toBe(false);
    expect(document.querySelector('#setup-wizard')).toBeNull();
  });

  it('ESC closes safely instead of dispatching LEAVE_ROOM', async () => {
    const ui = makeUi();
    const leaves = collectLeaves();
    renderSetupWizard(ui);
    // The shared Modal binds its capture-phase Escape listener in an
    // effect, so let the mount effects flush first.
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    leaves.cleanup();
    expect(leaves.events).toHaveLength(0);
    expect(ui._forceWizard).toBe(false);
    expect(document.querySelector('#setup-wizard')).toBeNull();
  });

  it('offers the same single safe exit in both modes, and no leave-the-room button', () => {
    for (const isAppClient of [false, true]) {
      renderSetupWizard(makeUi({ isAppClient }));
      expect(document.querySelector('[data-wizard-back]'), String(isAppClient)).toBeNull();
      expect(document.querySelector('[data-wizard-open-room]'), String(isAppClient)).not.toBeNull();
      closeSetupWizard();
    }
  });

  describe('dismissing a brand-new unconfigured room', () => {
    const CHOICE = '#close-new-campaign-choice';

    async function openPendingWizard() {
      const ui = makeUi({ isAppClient: true });
      ui._pendingCampaign = { name: 'Abandoned', system: 'dnd5e' };
      const events = [];
      const handler = (ev) => events.push(ev.detail);
      window.addEventListener(VTT_EVENTS.LEAVE_ROOM, handler);
      renderSetupWizard(ui);
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      return { ui, events, stop: () => window.removeEventListener(VTT_EVENTS.LEAVE_ROOM, handler) };
    }

    const pressEscape = () =>
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    // Modal binds its Escape listener in an effect, so wait for a paint.
    const flush = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

    it('ESC offers two named choices and does nothing yet', async () => {
      const { ui, events, stop } = await openPendingWizard();
      pressEscape();
      await flush();
      stop();

      const dialog = document.querySelector(CHOICE);
      expect(dialog).not.toBeNull();
      expect(dialog.textContent).toContain('Abandoned');
      const labels = [...dialog.querySelectorAll('[data-choice]')].map((b) => b.textContent);
      expect(labels).toEqual(['Keep as chat room', 'Leave room']);
      expect(events).toEqual([]);
      expect(ui._pendingCampaign).not.toBeNull();
      expect(document.querySelector('#setup-wizard')).not.toBeNull();
    });

    it('the close button offers the same choices', async () => {
      const { events, stop } = await openPendingWizard();
      fireEvent.click(document.querySelector('#setup-wizard .modal-close'));
      await flush();
      stop();

      expect(document.querySelector(CHOICE)).not.toBeNull();
      expect(events).toEqual([]);
    });

    it('Keep as chat room closes the wizard and leaves the room alone', async () => {
      const { ui, events, stop } = await openPendingWizard();
      pressEscape();
      await flush();
      fireEvent.click(document.querySelector(`${CHOICE} [data-choice="keep"]`));
      await flush();
      stop();

      expect(events).toEqual([]);
      expect(ui._forceWizard).toBe(false);
      expect(ui._pendingCampaign).toBeNull();
      expect(document.querySelector('#setup-wizard')).toBeNull();
      expect(document.querySelector(CHOICE)).toBeNull();
    });

    it('Leave room leaves without a second confirm', async () => {
      const { ui, events, stop } = await openPendingWizard();
      pressEscape();
      await flush();
      fireEvent.click(document.querySelector(`${CHOICE} [data-choice="leave"]`));
      await flush();
      stop();

      expect(events).toEqual([{ skipConfirm: true }]);
      expect(ui._forceWizard).toBe(false);
      expect(ui._pendingCampaign).toBeNull();
      expect(document.querySelector('#setup-wizard')).toBeNull();
    });

    it('asks again after the host tears the dialog down without a click', async () => {
      const { events, stop } = await openPendingWizard();
      pressEscape();
      await flush();
      // A second modal with the same id replaces the dialog without a click.
      confirm('Replacement', () => {}, { id: 'close-new-campaign-choice' });
      await flush();
      fireEvent.click(document.querySelector(`${CHOICE} [data-cancel]`));
      await flush();
      expect(document.querySelector(CHOICE)).toBeNull();

      fireEvent.click(document.querySelector('#setup-wizard .modal-close'));
      await flush();
      stop();

      expect(document.querySelector(CHOICE)).not.toBeNull();
      expect(events).toEqual([]);
    });

    it('ESC inside the dialog dismisses only the dialog', async () => {
      const { events, stop } = await openPendingWizard();
      pressEscape();
      await flush();
      pressEscape();
      await flush();
      stop();

      expect(document.querySelector(CHOICE)).toBeNull();
      expect(document.querySelector('#setup-wizard')).not.toBeNull();
      expect(events).toEqual([]);
    });
  });
});
