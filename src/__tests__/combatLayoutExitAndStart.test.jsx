import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h, render } from 'preact';
import { fireEvent, cleanup } from '@testing-library/preact';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Header } from '../ui/Header.jsx';
import { InitiativeBar } from '../ui/InitiativeBar.jsx';
import { bindPhaseToInitiative, unbindPhaseFromInitiative } from '../ui/ui-mode.js';
import {
  tablePhaseSignal,
  phaseManuallyOverriddenSignal,
} from '../state/ui-signals.js';
import { initiativeSignal, activeMapIdSignal, settingsSignal } from '../state/signals.js';
import { UI_MODES } from '../utils/constants.js';

vi.mock('@dnd-kit/core', () => ({
  DndContext: (props) => h('div', null, props.children),
  useSensor: vi.fn(),
  useSensors: vi.fn(() => []),
  PointerSensor: {},
  KeyboardSensor: {},
  closestCenter: vi.fn(),
}));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: vi.fn(() => ({
    attributes: {}, listeners: {}, setNodeRef: vi.fn(),
    transform: null, transition: undefined, isDragging: false,
  })),
  SortableContext: (props) => h('div', null, props.children),
  sortableKeyboardCoordinates: vi.fn(),
  verticalListSortingStrategy: vi.fn(),
  horizontalListSortingStrategy: vi.fn(),
}));

function makeUi({ isGM = false, active = false } = {}) {
  const init = { active, round: active ? 1 : 0, current_index: 0, order: active ? [{ token_id: 't1', name: 'Hero' }] : [] };
  initiativeSignal.value = init;
  settingsSignal.value = { name: 'Campaign', systemConfig: {}, gm_user_ids: isGM ? ['@u:hs'] : [] };
  return {
    state: {
      isGM: () => isGM,
      initiative: init,
      tokens: new Map([['t1', { id: 't1', name: 'Hero' }]]),
      settings: settingsSignal.value,
      roomMembers: [],
      fog: { mode: null, revealed: [] },
      map: { id: 'm1' },
      isTokenVisibleToPlayer: () => true,
    },
    widgetManager: { userId: '@u:hs', roomId: '!r:hs', canLeave: false },
    _isMyCombatTurn: () => false,
    rollInitiative: vi.fn(),
    endCombat: vi.fn(),
    reorderInitiative: vi.fn(),
  };
}

describe('5E: leave Combat layout freely & keep GM Start combat reachable', () => {
  let host;

  beforeEach(() => {
    localStorage.clear();
    initiativeSignal.value = { active: false, round: 0, current_index: 0, order: [] };
    tablePhaseSignal.value = UI_MODES.NARRATIVE;
    phaseManuallyOverriddenSignal.value = false;
    activeMapIdSignal.value = 'm1';
    host = document.createElement('div');
    document.body.appendChild(host);
  });

  afterEach(() => {
    cleanup();
    unbindPhaseFromInitiative();
    render(null, host);
    host.remove();
    activeMapIdSignal.value = null;
  });

  it('lets a player leave Combat layout via Header toggle and switch back if desired', () => {
    const ui = makeUi({ isGM: false, active: true });
    bindPhaseToInitiative('@u:hs', '!r:hs');
    tablePhaseSignal.value = UI_MODES.COMBAT;

    render(h(Header, { ui }), host);
    const leaveBtn = host.querySelector('#phase-toggle-btn');
    expect(leaveBtn).not.toBeNull();
    expect(leaveBtn.textContent).toBe('Narrative view');

    fireEvent.click(leaveBtn);
    expect(tablePhaseSignal.value).toBe(UI_MODES.NARRATIVE);
    expect(phaseManuallyOverriddenSignal.value).toBe(true);

    // Clicking again switches back to Combat view while combat is active
    render(h(Header, { ui }), host);
    const enterBtn = host.querySelector('#phase-toggle-btn');
    expect(enterBtn?.textContent).toBe('Combat view');
    fireEvent.click(enterBtn);
    expect(tablePhaseSignal.value).toBe(UI_MODES.COMBAT);
  });

  it('exits Combat layout when active combat ends even after manual Combat view toggle', () => {
    bindPhaseToInitiative('@u:hs', '!r:hs');
    initiativeSignal.value = { active: true, round: 1, current_index: 0, order: [] };
    expect(tablePhaseSignal.value).toBe(UI_MODES.COMBAT);

    // Simulate user having toggled out and back into Combat view (manual override true)
    phaseManuallyOverriddenSignal.value = true;
    tablePhaseSignal.value = UI_MODES.COMBAT;

    initiativeSignal.value = { active: false, round: 1, current_index: 0, order: [] };
    expect(tablePhaseSignal.value).toBe(UI_MODES.NARRATIVE);
  });

  it('keeps GM Start combat button reachable in InitiativeBar even when compact/Combat phase is active', () => {
    const ui = makeUi({ isGM: true, active: false });
    tablePhaseSignal.value = UI_MODES.COMBAT;
    render(h(InitiativeBar, { ui, compact: true }), host);

    const startBtn = host.querySelector('#start-combat-btn');
    expect(startBtn).not.toBeNull();
    fireEvent.click(startBtn);
    expect(ui.rollInitiative).toHaveBeenCalledTimes(1);
  });

  it('keeps ui-mode.js under 300 lines', () => {
    const src = readFileSync(join(process.cwd(), 'src/ui/ui-mode.js'), 'utf8');
    expect(src.split('\n').length).toBeLessThanOrEqual(300);
  });
});
