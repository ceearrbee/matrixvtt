/** The tour in the Table look: its text, its place in the shell and how a phone follows it. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, act, fireEvent } from '@testing-library/preact';

vi.mock('../ui/useIsMobile.js', () => ({ useIsMobile: vi.fn(() => false), isMobileViewport: () => false }));
vi.mock('../ui/MapStrip.jsx', () => ({ MapStrip: () => null }));
vi.mock('../ui/table/ToolRail.jsx', () => ({ ToolRail: () => null }));
vi.mock('../ui/table/TurnCards.jsx', () => ({ TurnCards: () => null }));
vi.mock('../ui/table/FullSheet.jsx', () => ({ FullSheet: () => null, useFullSheet: () => false }));
vi.mock('../ui/LogContainer.jsx', () => ({ LogContainer: () => null }));
vi.mock('../ui/DiceBar.jsx', () => ({ DiceBar: () => null }));
vi.mock('../ui/index-sections.js', () => ({ JournalDrawer: () => null, ScenesDrawer: () => null }));
vi.mock('../ui/ArrivalSurfaces.jsx', () => ({
  ArrivalSurfaces: ({ checklist, tour }) => h('div', { 'data-stub': 'arrival', 'data-checklist': String(checklist), 'data-offer': String(tour) }),
}));
vi.mock('../ui/sync/SyncProgress.jsx', () => ({ SyncProgress: () => null }));
vi.mock('../ui/FloatingDoc.jsx', () => ({ FloatingDocs: () => null, openDoc: () => {} }));
vi.mock('../ui/LegacyChatPopups.jsx', () => ({ LegacyChatPopups: () => null }));

const { TableShell } = await import('../ui/table/TableShell.jsx');
const { tableTourFor } = await import('../ui/table/guide/table-tour.js');
const { phonePane } = await import('../ui/table/phone-panes.js');
const { useIsMobile } = await import('../ui/useIsMobile.js');
const { startTour, endTour } = await import('../ui/tour/tour-state.js');
const { getGameSystemPresets } = await import('../state/rulesets.js');
const { activeMapIdSignal, charactersSignal } = await import('../state/signals.js');
const { resetPhonePaneSignals } = await import('../state/ui-signals/reset.js');

const PRESETS = getGameSystemPresets();
const ME = '@me:m';
const MAP = { id: 'm-1', name: 'Crypt' };
const MARA = { id: 'c-1', name: 'Mara', type: 'pc', player_user_id: ME, hp_current: 9, hp_max: 12, attributes: { str: 12 } };

function mount({ isGM = false, map = /** @type {any} */ (null), characters = [MARA], isAppClient = false } = {}) {
  const byId = new Map(characters.map((c) => [c.id, c]));
  charactersSignal.value = byId;
  activeMapIdSignal.value = map?.id ?? null;
  const widgetManager = { userId: ME, roomId: '!r:m', isAppClient };
  const ui = /** @type {any} */ ({
    widgetManager, activityLog: [], _isMyCombatTurn: () => false, switchTab: vi.fn(), rollDice: vi.fn(),
    state: {
      isGM: () => isGM, map, widgetManager, powerLevels: {}, roomMembers: [], initiative: { active: false, order: [] },
      tokens: new Map(), characters: byId, npcs: new Map(), items: new Map(), spells: new Map(), maps: new Map(map ? [[map.id, map]] : []),
      handouts: new Map(), pages: new Map(), fog: {}, selectedToken: null, getCurrentCharacter: () => null,
      canEditEntity: (c) => isGM || c.player_user_id === ME,
      settings: { name: 'Thursday group', system: 'dnd5e', systemConfig: PRESETS.dnd5e }, yjs: { settingsMap: new Map([['', {}]]) },
    },
  });
  return render(h(TableShell, { ui }));
}

const popover = () => document.querySelector('.tour-popover');
const title = () => popover()?.querySelector('.tour-popover__title').textContent;
const next = () => [...popover().querySelectorAll('button')].find((b) => /^(Next|Done)$/.test(b.textContent));
const frame = () => act(async () => { await new Promise((r) => requestAnimationFrame(() => r(undefined))); });

/** Walks the running tour and returns what each step reports. */
async function walk(read) {
  const seen = [];
  await frame();
  while (popover()) {
    seen.push(read());
    fireEvent.click(next());
    await frame();
  }
  return seen;
}

beforeEach(() => {
  localStorage.clear();
  vi.mocked(useIsMobile).mockReturnValue(false);
  resetPhonePaneSignals();
  endTour();
  // happy-dom lays nothing out, so every element gets a box.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(/** @type {any} */ ({
    left: 10, top: 10, width: 100, height: 40, right: 110, bottom: 50,
  }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  charactersSignal.value = new Map();
  activeMapIdSignal.value = null;
});

describe('Table tour text', () => {
  it.each([[true], [false]])('has at most 6 steps of at most 2 short sentences (GM: %s)', (isGM) => {
    const steps = tableTourFor({ isGM });
    expect(steps.length).toBeGreaterThanOrEqual(5);
    expect(steps.length).toBeLessThanOrEqual(6);
    expect(new Set(steps.map((s) => s.anchor)).size).toBe(steps.length);
    for (const { body } of steps) {
      expect(body.match(/[.!?](\s|$)/g).length, body).toBeLessThanOrEqual(2);
      expect(body.length, body).toBeLessThanOrEqual(140);
    }
  });

  it('names the harm track of the sheet, whatever the system calls it', () => {
    const sheet = (harm) => tableTourFor({ isGM: false, harm }).find((s) => s.anchor === 'sheet').body;
    expect(sheet('Stress')).toContain('Stress');
    expect(sheet('Stress')).not.toMatch(/HP|hit points/i);
    expect(sheet(undefined)).not.toContain('undefined');
  });
});

describe('Table tour where there is no chat box', () => {
  const story = (hasComposer) => tableTourFor({ isGM: false, hasComposer }).find((s) => s.anchor === 'story').body;

  it('sends the reader to their chat app, since the widget has no box to write in', () => {
    expect(story(false)).toContain('Write in your chat app.');
    expect(story(false)).not.toMatch(/box/);
    expect(story(true)).toContain('Write in the box below it.');
  });

  it.each([[true], [false]])('is told the shell (standalone: %s)', async (isAppClient) => {
    mount({ isAppClient });
    act(() => { startTour(); });
    const bodies = await walk(() => popover()?.querySelector('.tour-popover__body')?.textContent ?? '');
    expect(bodies.some((b) => b.includes('Write in the box below it.'))).toBe(isAppClient);
    expect(bodies.some((b) => b.includes('Write in your chat app.'))).toBe(!isAppClient);
  });
});

describe('Table tour on a phone', () => {
  it('says where the other dice are, since the set is not on screen', () => {
    const dice = (phone) => tableTourFor({ isGM: false, phone }).find((s) => s.anchor === 'dice').body;
    expect(dice(true)).toContain('Options');
    expect(dice(false)).not.toContain('Options');
  });
});

describe('Table tour in the shell', () => {
  it.each([[true], [false]])('walks every step for the role (GM: %s)', async (isGM) => {
    mount({ isGM });
    act(() => { startTour(); });
    expect(await walk(title)).toEqual(tableTourFor({ isGM }).map((s) => s.title));
  });

  it('turns a phone to the pane each step is on, and ends on the map', async () => {
    vi.mocked(useIsMobile).mockReturnValue(true);
    mount({ map: MAP });
    act(() => { startTour(); });
    const steps = tableTourFor({ isGM: false });
    expect(await walk(phonePane)).toEqual(steps.map((s) => s.pane));
    expect(phonePane()).toBe('table');
  });

  it('raises a lowered place while it runs', async () => {
    const { container } = mount({ map: MAP });
    const low = () => /** @type {HTMLElement} */ (container.querySelector('.table-surface')).dataset.low;
    // The test window is 1024 px wide, where a place starts lowered.
    expect(low()).toBe('true');
    act(() => { startTour(); });
    expect(low()).toBe('false');
    act(() => { endTour(); });
    expect(low()).toBe('true');
  });

  it('is offered to a GM, and to a player once they have a character', () => {
    const offered = (opts) => {
      const { container } = mount(opts);
      const { checklist, offer } = /** @type {HTMLElement} */ (container.querySelector('[data-stub="arrival"]')).dataset;
      cleanup();
      return { checklist, offer };
    };
    expect(offered({ isGM: true, characters: [] })).toEqual({ checklist: 'false', offer: 'true' });
    expect(offered({ characters: [] })).toEqual({ checklist: 'false', offer: 'false' });
    expect(offered({})).toEqual({ checklist: 'false', offer: 'true' });
  });

  it('is offered to a player who chose to just watch, and skips the steps that need a sheet', async () => {
    const { container, getByRole } = mount({ characters: [] });
    const offer = () => /** @type {HTMLElement} */ (container.querySelector('[data-stub="arrival"]')).dataset.offer;
    expect(offer()).toBe('false');
    fireEvent.click(getByRole('button', { name: /^Just watch/ }));
    expect(offer()).toBe('true');
    act(() => { startTour(); });
    expect(await walk(title)).toEqual(['The middle', 'Dice', 'The story', 'Menu and guide']);
  });
});
