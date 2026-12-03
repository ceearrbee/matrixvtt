// Players place templates under the same switch as drawing, each stamped
// with its author, and remove only their own; the template button lives
// in the Draw group and its keys work for players.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { h } from 'preact';
import { render, fireEvent } from '@testing-library/preact';
import { StateManager } from '../state/StateManager.js';
import { ErrorType } from '../utils/errorHandling.js';
import { MapStrip } from '../ui/MapStrip.jsx';
import { useKeyboardShortcuts } from '../ui/useKeyboardShortcuts.js';
import { tablePhaseSignal, activeToolGroupSignal } from '../state/ui-signals.js';
import { UI_MODES, TOOL_GROUPS } from '../utils/constants.js';
import { loadTestMap } from './helpers/loadedMap.js';

const ME = '@me:s';

function mkSM({ gm = false, settings = {} } = {}) {
  const sm = new StateManager({ sendStateEvent: vi.fn(async () => 'e'), userId: ME, isWidgetStub: true, roomId: '!r:s' }, null);
  sm.settings = { name: 'S', system: 'generic', grid_px: 40, ...settings };
  sm.powerLevels = { users: { [ME]: gm ? 50 : 0, '@gm:s': 100 } };
  return sm;
}

const tpl = (id, extra = {}) => ({ id, map_id: 'm1', shape: 'circle', origin: { col: 1, row: 1 }, radius: 2, ...extra });

async function errorType(promise) {
  try { await promise; } catch (e) { return e.type; }
  return null;
}

describe('player template writers', () => {
  it('lets a player place a template stamped with their user id', async () => {
    const sm = mkSM();
    await sm.addTemplate(tpl('t1', { author_id: '@other:s' }));
    expect(sm.yjs.templatesMap.get('t1').author_id).toBe(ME);
  });

  it('refuses a player template when the GM turned player drawing off', async () => {
    const sm = mkSM({ settings: { players_can_draw: false } });
    expect(await errorType(sm.addTemplate(tpl('t1')))).toBe(ErrorType.PERMISSION);
    expect(sm.yjs.templatesMap.has('t1')).toBe(false);
  });

  it('lets a player remove only their own template', async () => {
    const sm = mkSM();
    sm.yjs.templatesMap.set('mine', tpl('mine', { author_id: ME }));
    sm.yjs.templatesMap.set('theirs', tpl('theirs', { author_id: '@other:s' }));
    await sm.removeTemplate('mine');
    expect(await errorType(sm.removeTemplate('theirs'))).toBe(ErrorType.PERMISSION);
    expect([...sm.yjs.templatesMap.keys()]).toEqual(['theirs']);
  });

  it('lets the GM remove any template', async () => {
    const sm = mkSM({ gm: true });
    sm.yjs.templatesMap.set('theirs', tpl('theirs', { author_id: '@other:s' }));
    await sm.removeTemplate('theirs');
    expect(sm.yjs.templatesMap.size).toBe(0);
  });
});

function HookHost({ ui }) {
  useKeyboardShortcuts(ui);
  return null;
}

function mkUi() {
  return {
    state: { isGM: () => false, canDraw: () => true, map: loadTestMap() },
    mapRenderer: { setTool: vi.fn() },
    setDrawTool: vi.fn(),
    toggleDebugMode: () => {},
  };
}

describe('player template controls', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    tablePhaseSignal.value = UI_MODES.NARRATIVE;
    activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
  });

  it('puts the template button in the player\'s Draw group', () => {
    const { container } = render(h(MapStrip, { ui: mkUi() }));
    fireEvent.click(container.querySelector(`[data-tool-group="${TOOL_GROUPS.DRAWING}"]`));
    expect(container.querySelector('.dtb-btn[data-tool="template-circle"]')).not.toBeNull();
  });

  it('lets a player pick a template shape by key', () => {
    const ui = mkUi();
    render(h(HookHost, { ui }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', code: 'KeyT', bubbles: true }));
    expect(ui.mapRenderer.setTool).toHaveBeenCalledWith('template-circle');
  });
});
