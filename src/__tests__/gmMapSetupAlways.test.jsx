/**
 * The Prep gate is gone. A GM always has Map setup on the toolbar, the
 * New button in the header and the authoring controls on sheets, with
 * no workspace to switch on first. Players are unaffected.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/preact';
import { render as prender, h } from 'preact';
import { Header } from '../ui/Header.jsx';
import { MapStrip } from '../ui/MapStrip.jsx';
import { buildGlobalMenuItems } from '../ui/global-menu-items.js';
import * as uiSignals from '../state/ui-signals.js';
import * as uiMode from '../ui/ui-mode.js';
import { settingsSignal, initiativeSignal, roomMembersSignal } from '../state/signals.js';
import { tablePhaseSignal, activeToolGroupSignal } from '../state/ui-signals.js';
import { UI_MODES, TOOL_GROUPS } from '../utils/constants.js';
import { loadTestMap } from './helpers/loadedMap.js';

function makeUi({ isGM = true } = {}) {
  return /** @type {any} */ ({
    state: {
      isGM: () => isGM,
      tokens: new Map(), maps: new Map(),
      map: loadTestMap(),
      roomMembers: [],
      settings: { name: 'r', systemConfig: {}, gm_user_ids: isGM ? ['@me:m'] : [] },
      initiative: { active: false, round: 0, current_index: 0, order: [] },
      fog: { mode: null, revealed: [] },
    },
    widgetManager: { userId: '@me:m', roomId: '!r:m', canLeave: false },
  });
}

beforeEach(() => {
  localStorage.clear();
  settingsSignal.value = { name: 'r', systemConfig: {}, gm_user_ids: [] };
  initiativeSignal.value = { active: false, round: 0, current_index: 0, order: [] };
  roomMembersSignal.value = [];
  tablePhaseSignal.value = UI_MODES.NARRATIVE;
  activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
});

describe('no Prep toggle anywhere', () => {
  afterEach(cleanup);

  it('the header has no Prep button', () => {
    const { container } = render(h(Header, { ui: makeUi() }));
    expect(container.querySelector('#gm-prep-btn')).toBeNull();
    expect(container.querySelector('[data-tour="prep"]')).toBeNull();
  });

  it('the prep signals and setter no longer exist', () => {
    expect(uiSignals).not.toHaveProperty('gmPrepActiveSignal');
    expect(uiSignals).not.toHaveProperty('tableModeSignal');
    expect(uiMode).not.toHaveProperty('setGmPrep');
  });
});

describe('header authoring entries for a GM', () => {
  afterEach(cleanup);

  it('shows Create new without any switch', () => {
    const { container } = render(h(Header, { ui: makeUi() }));
    expect(container.querySelector('#new-entity-btn')).not.toBeNull();
  });

  it('moves GM tools out of the header into the global menu', () => {
    const { container } = render(h(Header, { ui: makeUi() }));
    expect(container.querySelector('#gm-controls-btn')).toBeNull();
    const gmItems = buildGlobalMenuItems(makeUi(), { isGM: true, canLeave: false });
    expect(gmItems.map((i) => i.key)).toContain('gm-tools');
    const playerItems = buildGlobalMenuItems(makeUi({ isGM: false }), { isGM: false, canLeave: false });
    expect(playerItems.map((i) => i.key)).not.toContain('gm-tools');
  });

  it('shows a player neither', () => {
    const { container } = render(h(Header, { ui: makeUi({ isGM: false }) }));
    expect(container.querySelector('#new-entity-btn')).toBeNull();
    expect(container.querySelector('#gm-controls-btn')).toBeNull();
  });
});

describe('map Map setup group for a GM', () => {
  let host;
  beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); });
  afterEach(() => { prender(null, host); host.remove(); });

  const groups = () => [...host.querySelectorAll('[data-tool-group]')]
    .map((b) => b.getAttribute('data-tool-group'));

  it('is offered next to Nav and Draw in narrative', () => {
    prender(h(MapStrip, { ui: makeUi() }), host);
    expect(groups()).toEqual([TOOL_GROUPS.NAVIGATION, TOOL_GROUPS.DRAWING, TOOL_GROUPS.GM]);
  });

  it('is offered during combat with no Edit scene button', () => {
    tablePhaseSignal.value = UI_MODES.COMBAT;
    prender(h(MapStrip, { ui: makeUi() }), host);
    expect(groups()).toContain(TOOL_GROUPS.GM);
    expect(host.querySelector('.draw-toolbar__scene-edit')).toBeNull();
  });

  it('shows the add-token action once selected', () => {
    activeToolGroupSignal.value = TOOL_GROUPS.GM;
    prender(h(MapStrip, { ui: makeUi() }), host);
    expect(host.querySelector('[data-scene-action="add-token"]')).not.toBeNull();
  });

  it('is never offered to a player', () => {
    activeToolGroupSignal.value = TOOL_GROUPS.GM;
    prender(h(MapStrip, { ui: makeUi({ isGM: false }) }), host);
    expect(groups()).not.toContain(TOOL_GROUPS.GM);
    expect(host.querySelector('[data-scene-action="add-token"]')).toBeNull();
  });
});
