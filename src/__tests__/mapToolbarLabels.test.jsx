/**
 * Map toolbar discoverability contract. The toolbar is a compact
 * floating strip: icons and tooltips by default on a narrow mouse
 * screen, with a visible name and shortcut beside each tool on touch,
 * on wide screens, or when the user's setting asks (toolbarLabels.test.jsx).
 * Each tool must carry an accessible name and a tooltip either way.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, h } from 'preact';
import { MapStrip } from '../ui/MapStrip.jsx';
import { tablePhaseSignal, toolbarLabelsSignal } from '../state/ui-signals.js';
import { UI_MODES } from '../utils/constants.js';
import { loadTestMap } from './helpers/loadedMap.js';

function makeUi({ isGM = true } = {}) {
  return /** @type {any} */ ({
    state: {
      isGM: () => isGM,
      tokens: new Map(),
      maps: new Map(),
      map: loadTestMap(),
      settings: { name: 'r', systemConfig: {}, gm_user_ids: isGM ? ['@me:m'] : [] },
      initiative: { active: false, round: 0, current_index: 0, order: [] },
      fog: { mode: null, revealed: [] },
    },
    widgetManager: { userId: '@me:m', roomId: '!r:m' },
  });
}

describe('map toolbar discoverability', () => {
  let host;
  beforeEach(() => {
    tablePhaseSignal.value = UI_MODES.NARRATIVE;
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(() => { render(null, host); host.remove(); toolbarLabelsSignal.value = 'auto'; });

  it('every tool button has an accessible name and a tooltip', () => {
    render(h(MapStrip, { ui: makeUi() }), host);
    const buttons = host.querySelectorAll('.dtb-btn[data-tool]');
    expect(buttons.length).toBeGreaterThan(0);
    for (const btn of buttons) {
      expect(btn.getAttribute('aria-label'), `tool ${btn.dataset.tool} aria-label`).toBeTruthy();
      expect(btn.getAttribute('title'), `tool ${btn.dataset.tool} title`).toBeTruthy();
      expect(btn.getAttribute('data-tooltip'), `tool ${btn.dataset.tool} data-tooltip`).toBeTruthy();
    }
  });

  it('GM scene action buttons also carry data-tooltip', () => {
    render(h(MapStrip, { ui: makeUi({ isGM: true }) }), host);
    const sceneActions = host.querySelectorAll('.dtb-btn[data-scene-action]');
    for (const btn of sceneActions) {
      expect(btn.getAttribute('data-tooltip'), `action ${btn.dataset.sceneAction} data-tooltip`).toBeTruthy();
    }
  });

  it('keeps the strip compact when labels are off: the name lives in the tooltip', () => {
    toolbarLabelsSignal.value = 'off';
    render(h(MapStrip, { ui: makeUi() }), host);
    expect(host.querySelector('.dtb-btn__label')).toBeNull();
  });

  it('shows the name and key beside each tool when labels are on', () => {
    toolbarLabelsSignal.value = 'on';
    render(h(MapStrip, { ui: makeUi() }), host);
    for (const btn of host.querySelectorAll('.dtb-btn[data-tool]')) {
      expect(btn.querySelector('.dtb-btn__label'), `tool ${btn.dataset.tool}`).not.toBeNull();
    }
  });

  it('tool tooltips carry the keyboard shortcut', () => {
    render(h(MapStrip, { ui: makeUi() }), host);
    // Pointer is in the default Nav group, so it always renders.
    const pointer = host.querySelector('.dtb-btn[data-tool="pointer"]');
    expect(pointer.getAttribute('title')).toMatch(/\(V\)/);
  });
});
