/** The edge folder in the Table look: tabs, the sheet under each, and tabs that come with the moment. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, within, act } from '@testing-library/preact';
import { EdgeFolder } from '../ui/table/EdgeFolder.jsx';
import { activeMapIdSignal, charactersSignal, initiativeSignal, tokensSignal, fogSignal } from '../state/signals.js';
import { activeMapToolSignal, selectedTokenSignal, selectedTokenIdsSignal } from '../state/ui-signals.js';

const ORC = { id: 't-orc', name: 'Orc Chieftain', type: 'npc', map_id: 'm-1', col: 1, row: 1 };
const MARA = { id: 't-mara', name: 'Mara', type: 'pc', map_id: 'm-1', owner_user_id: '@me:m', sheet_id: 'c-mara', conditions: ['prone'] };
const MARA_SHEET = { id: 'c-mara', name: 'Mara', type: 'pc', hp_current: 9, hp_max: 12 };
const ME = '@me:m';

function mount({ isGM = true, fighting = false, myTurn = false, withCharacter = true } = {}) {
  activeMapIdSignal.value = 'm-1';
  fogSignal.value = new Map([['m-1', { mode: 'visible', revealed: [] }]]);
  tokensSignal.value = new Map([[ORC.id, ORC], [MARA.id, MARA]]);
  charactersSignal.value = new Map(withCharacter ? [[MARA_SHEET.id, MARA_SHEET]] : []);
  initiativeSignal.value = fighting
    ? { active: true, round: 1, current_index: 0, order: [{ token_id: ORC.id, name: 'Orc Chieftain' }] }
    : { active: false, order: [] };
  const state = {
    isGM: () => isGM, canDraw: () => true, map: { id: 'm-1' }, tokens: tokensSignal.value, characters: charactersSignal.value,
    getCurrentCharacter: () => null, canEditEntity: (c) => c.id === MARA_SHEET.id, selectedToken: null,
    initiative: initiativeSignal.value, widgetManager: { userId: ME }, settings: { systemConfig: { dice: { check: '1d20' } } },
  };
  const ui = /** @type {any} */ ({
    state, widgetManager: state.widgetManager, _isMyCombatTurn: () => myTurn,
    setDrawTool: vi.fn(), pingLocation: vi.fn(), rollInitiative: vi.fn(), nextTurn: vi.fn(), prevTurn: vi.fn(), endCombat: vi.fn(),
    undoDrawing: vi.fn(), zoomIn: vi.fn(), rollDice: vi.fn(), selectCharacterById: vi.fn(), toggleCombatAction: vi.fn(),
    mapRenderer: { showDamageDialog: vi.fn(), showConditionDialog: vi.fn(), toggleTokenVisibility: vi.fn(), showTokenContextMenu: vi.fn() },
    _showAttackFromTargetModal: vi.fn(),
  });
  const view = render(h(EdgeFolder, { ui, isGM, fogOpen: false, onFogOpen: vi.fn() }));
  const tabs = () => view.getAllByRole('tab').map((t) => t.textContent);
  const panel = () => within(view.getByRole('tabpanel'));
  return { ui, tabs, panel, ...view };
}

afterEach(() => {
  cleanup();
  activeMapIdSignal.value = null; activeMapToolSignal.value = 'pointer';
  selectedTokenSignal.value = null; selectedTokenIdsSignal.value = new Set();
  tokensSignal.value = new Map(); charactersSignal.value = new Map(); fogSignal.value = new Map();
  initiativeSignal.value = { active: false, order: [] };
});

describe('tabs', () => {
  it('are a vertical tablist of the GM\'s five, with Play open and one tabpanel', () => {
    const { tabs, getByRole, getAllByRole } = mount();
    expect(getByRole('tablist').getAttribute('aria-orientation')).toBe('vertical');
    expect(tabs()).toEqual(['Play', 'Map', 'Draw', 'Fight', 'More']);
    expect(getAllByRole('tab').map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false', 'false']);
    expect(getAllByRole('tabpanel')).toHaveLength(1);
    expect(getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(getByRole('tab', { name: 'Play' }).id);
  });

  it('open on a press, and the arrow keys move between them without opening one', () => {
    const { getByRole } = mount();
    const play = getByRole('tab', { name: 'Play' });
    play.focus();
    fireEvent.keyDown(play, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(getByRole('tab', { name: 'Map' }));
    expect(getByRole('tab', { name: 'Map' }).getAttribute('aria-selected')).toBe('false');
    fireEvent.keyDown(document.activeElement, { key: 'End' });
    expect(document.activeElement).toBe(getByRole('tab', { name: 'More' }));
    fireEvent.keyDown(document.activeElement, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(play);
    fireEvent.click(getByRole('tab', { name: 'Map' }));
    expect(getByRole('tab', { name: 'Map' }).getAttribute('aria-selected')).toBe('true');
  });

  it('give a player Me, Play, Draw and More, and no tool of the GM', () => {
    const { tabs } = mount({ isGM: false });
    expect(tabs()).toEqual(['Me', 'Play', 'Draw', 'More']);
  });
});

describe('the GM sheets', () => {
  it('Play lists Select, Measure and Ping, and the tool in hand is marked', () => {
    const { ui, panel } = mount();
    expect(panel().getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Select/Move tool (V)', 'Measure tool (M)', 'Ping tool (G)']);
    fireEvent.click(panel().getByRole('button', { name: 'Measure tool (M)' }));
    expect(ui.setDrawTool).toHaveBeenCalledWith('measure');
    expect(panel().getByRole('button', { name: 'Measure tool (M)' }).className).toContain('dtb-btn--active');
    fireEvent.click(panel().getByRole('button', { name: 'Ping tool (G)' }));
    expect(ui.pingLocation).toHaveBeenCalled();
  });

  it('Map holds Player view and Add', () => {
    const { getByRole, panel } = mount();
    fireEvent.click(getByRole('tab', { name: 'Map' }));
    expect(panel().getByRole('button', { name: 'Player view' })).toBeTruthy();
    expect(panel().getByRole('button', { name: 'Add to this map' })).toBeTruthy();
  });

  it('Draw holds the drawing tools and Erase', () => {
    const { ui, getByRole, panel } = mount();
    fireEvent.click(getByRole('tab', { name: 'Draw' }));
    expect(panel().getByRole('button', { name: 'Pencil tool (P)' })).toBeTruthy();
    expect(panel().getByRole('button', { name: 'Erase tool (E)' })).toBeTruthy();
    fireEvent.click(panel().getByRole('button', { name: 'Rectangle tool (R)' }));
    expect(ui.setDrawTool).toHaveBeenCalledWith('rect');
  });

  it('Fight starts combat when idle', () => {
    const { ui, getByRole, panel } = mount();
    fireEvent.click(getByRole('tab', { name: 'Fight' }));
    expect(panel().queryByRole('button', { name: 'Next turn' })).toBeNull();
    fireEvent.click(panel().getByRole('button', { name: 'Start combat' }));
    expect(ui.rollInitiative).toHaveBeenCalled();
  });

  it('Fight steps and ends a fight that is on', () => {
    const { ui, getByRole, panel } = mount({ fighting: true });
    fireEvent.click(getByRole('tab', { name: 'Fight' }));
    expect(panel().queryByRole('button', { name: 'Start combat' })).toBeNull();
    fireEvent.click(panel().getByRole('button', { name: 'Next turn' }));
    fireEvent.click(panel().getByRole('button', { name: 'Previous turn' }));
    fireEvent.click(panel().getByRole('button', { name: 'End combat' }));
    expect([ui.nextTurn, ui.prevTurn, ui.endCombat].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
  });

  it('More lists Undo, Redo and the zoom rows', () => {
    const { ui, getByRole, panel } = mount();
    fireEvent.click(getByRole('tab', { name: 'More' }));
    expect(panel().getAllByRole('button').map((b) => b.textContent.replace(/Ctrl\+\w$/, ''))).toEqual(['Undo', 'Redo', 'Zoom in', 'Zoom out', 'Fit to screen']);
    fireEvent.click(panel().getByRole('button', { name: /^Zoom in/ }));
    expect(ui.zoomIn).toHaveBeenCalled();
  });
});

describe('a selected token', () => {
  it('brings a tab named after it, open and marked new, with the token\'s quick actions', () => {
    const { getByRole, tabs, panel } = mount();
    expect(tabs()).not.toContain('Orc');
    act(() => { selectedTokenSignal.value = ORC.id; });
    expect(tabs()[0]).toMatch(/^Orc/);
    const tab = getByRole('tab', { name: /^Orc/ });
    expect(tab.getAttribute('aria-selected')).toBe('true');
    expect(tab.className).toContain('edge-folder__tab--fresh');
    const names = panel().getAllByRole('button').map((b) => b.textContent);
    expect(names).toEqual(expect.arrayContaining(['Sheet', 'Damage', 'Heal', 'Condition', 'Hide']));
  });

  it('runs an action the token bar offers', () => {
    const { ui, panel } = mount();
    act(() => { selectedTokenSignal.value = ORC.id; });
    fireEvent.click(panel().getByRole('button', { name: 'Damage' }));
    expect(ui.mapRenderer.showDamageDialog).toHaveBeenCalledWith(ORC.id, 'damage');
  });

  it('keeps the new mark until the user opens the tab, and goes back to the tab last open before it when the token is let go', () => {
    const { getByRole, tabs } = mount();
    fireEvent.click(getByRole('tab', { name: 'Map' }));
    act(() => { selectedTokenSignal.value = ORC.id; });
    fireEvent.click(getByRole('tab', { name: 'Fight' }));
    expect(getByRole('tab', { name: /^Orc/ }).className).toContain('edge-folder__tab--fresh');
    fireEvent.click(getByRole('tab', { name: /^Orc/ }));
    expect(getByRole('tab', { name: /^Orc/ }).className).not.toContain('edge-folder__tab--fresh');
    act(() => { selectedTokenSignal.value = null; });
    expect(tabs()).toEqual(['Play', 'Map', 'Draw', 'Fight', 'More']);
    expect(getByRole('tab', { name: 'Fight' }).getAttribute('aria-selected')).toBe('true');
  });
});

describe('a player', () => {
  it('sees their character in Me, rolls a check and opens the sheet', () => {
    const { ui, getByRole, panel } = mount({ isGM: false });
    fireEvent.click(getByRole('tab', { name: 'Me' }));
    expect(panel().getByText(/Mara.*9 of 12/)).toBeTruthy();
    fireEvent.click(panel().getByRole('button', { name: 'Roll a check' }));
    expect(ui.rollDice).toHaveBeenCalledWith('1d20');
    fireEvent.click(panel().getByRole('button', { name: /^Conditions/ }));
    expect(ui.mapRenderer.showConditionDialog).toHaveBeenCalledWith(MARA.id);
    fireEvent.click(panel().getByRole('button', { name: 'Open my sheet' }));
    expect(ui.selectCharacterById).toHaveBeenCalledWith(MARA_SHEET.id);
  });

  it('gets a Turn tab, open by itself, on their turn in a fight', () => {
    const { ui, tabs, getByRole, panel } = mount({ isGM: false, fighting: true, myTurn: true });
    expect(tabs()[0]).toMatch(/^Turn/);
    expect(getByRole('tab', { name: /^Turn/ }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(panel().getByRole('button', { name: 'End my turn' }));
    expect(ui.nextTurn).toHaveBeenCalled();
  });

  it('can attack the foe they selected on their turn', () => {
    const { ui, panel } = mount({ isGM: false, fighting: true, myTurn: true });
    act(() => { selectedTokenSignal.value = ORC.id; });
    fireEvent.click(panel().getByRole('button', { name: /^Attack Orc/ }));
    expect(ui._showAttackFromTargetModal).toHaveBeenCalledWith(ORC.id);
  });
});
