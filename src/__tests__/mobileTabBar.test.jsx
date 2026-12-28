/**
 * MobileTabBar - phone bottom navigation. Switches `mobilePaneSignal`
 * between the four shell surfaces; the Panel tab's label tracks the
 * active phase.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';

const locked = vi.hoisted(() => ({ journal: false }));
vi.mock('../ui/guides/guide-view.js', async (original) => ({ ...(await original()), isAreaLocked: () => locked.journal }));

import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { MobileTabBar } from '../ui/MobileTabBar.jsx';
import { mobilePaneSignal, mobilePaneChosenSignal, tablePhaseSignal, openIconRailDrawerSignal } from '../state/ui-signals.js';
import { UI_MODES } from '../utils/constants.js';

function makeUi(isGM = false) {
  return { state: { isGM: () => isGM } };
}

afterEach(() => {
  cleanup();
  mobilePaneSignal.value = 'chat';
  mobilePaneChosenSignal.value = false;
  tablePhaseSignal.value = UI_MODES.NARRATIVE;
  openIconRailDrawerSignal.value = null;
  locked.journal = false;
});

describe('MobileTabBar', () => {
  it('renders the four panes and marks the active one', () => {
    mobilePaneSignal.value = 'chat';
    const { getByLabelText } = render(h(MobileTabBar, { ui: makeUi() }));
    expect(getByLabelText('Chat').getAttribute('aria-current')).toBe('page');
    expect(getByLabelText('Map').getAttribute('aria-current')).toBeNull();
    expect(getByLabelText('Journal')).toBeTruthy();
  });

  it('clicking a tab sets mobilePaneSignal', () => {
    const { getByLabelText } = render(h(MobileTabBar, { ui: makeUi() }));
    fireEvent.click(getByLabelText('Map'));
    expect(mobilePaneSignal.value).toBe('map');
  });

  it.each([[false, 'journal'], [true, 'scenes']])('Journal opens a page when none is open (journal locked: %s)', (journal, drawer) => {
    locked.journal = journal;
    const { getByLabelText } = render(h(MobileTabBar, { ui: makeUi() }));
    fireEvent.click(getByLabelText('Journal'));
    expect(openIconRailDrawerSignal.value).toBe(drawer);
  });

  it('Journal keeps the page that is open', () => {
    openIconRailDrawerSignal.value = 'menu';
    const { getByLabelText } = render(h(MobileTabBar, { ui: makeUi() }));
    fireEvent.click(getByLabelText('Journal'));
    expect(openIconRailDrawerSignal.value).toBe('menu');
  });

  it('records that the user chose a pane', () => {
    const { getByLabelText } = render(h(MobileTabBar, { ui: makeUi() }));
    expect(mobilePaneChosenSignal.value).toBe(false);
    fireEvent.click(getByLabelText('Chat'));
    expect(mobilePaneChosenSignal.value).toBe(true);
  });

  it('gives every pane a selector that survives the label swap', () => {
    const { container } = render(h(MobileTabBar, { ui: makeUi() }));
    const panes = [...container.querySelectorAll('[data-mobile-tab]')].map((b) =>
      b.getAttribute('data-mobile-tab')
    );
    expect(panes).toEqual(['chat', 'map', 'panel', 'journal']);
  });

  it('keeps the panel hook stable while its label changes', () => {
    tablePhaseSignal.value = UI_MODES.COMBAT;
    const combat = render(h(MobileTabBar, { ui: makeUi(true) }));
    expect(combat.container.querySelector('[data-mobile-tab="panel"]')).toBeTruthy();
    cleanup();

    tablePhaseSignal.value = UI_MODES.NARRATIVE;
    const narrative = render(h(MobileTabBar, { ui: makeUi(true) }));
    expect(narrative.container.querySelector('[data-mobile-tab="panel"]')).toBeTruthy();
  });

  it('Panel tab label tracks the phase', () => {
    tablePhaseSignal.value = UI_MODES.COMBAT;
    const combat = render(h(MobileTabBar, { ui: makeUi(true) }));
    expect(combat.getByLabelText('Combat')).toBeTruthy();
    cleanup();

    tablePhaseSignal.value = UI_MODES.NARRATIVE;
    const sheet = render(h(MobileTabBar, { ui: makeUi() }));
    expect(sheet.getByLabelText('Sheet')).toBeTruthy();
  });
});
