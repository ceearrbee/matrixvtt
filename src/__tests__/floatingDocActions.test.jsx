import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h, render } from 'preact';
import { fireEvent, cleanup, waitFor } from '@testing-library/preact';
import { act } from 'preact/test-utils';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FloatingDocs, openDoc, closeAllDocs } from '../ui/FloatingDoc.jsx';
import { handoutsSignal, pagesSignal } from '../state/signals.js';
import { PAGE_VISIBILITY } from '../utils/constants.js';
import { lookSignal } from '../state/ui-signals.js';
import { LOOKS } from '../utils/ui-constants.js';

function makeUi({ isGM = true, userId = '@gm:hs', handouts = new Map(), pages = new Map() } = {}) {
  handoutsSignal.value = new Map(handouts);
  pagesSignal.value = new Map(pages);
  return {
    state: {
      isGM: () => isGM,
      userId,
      widgetManager: { userId },
      handouts,
      pages,
      tables: new Map(),
      characters: new Map(),
      npcs: new Map(),
      items: new Map(),
      spells: new Map(),
      maps: new Map(),
      refreshing: false,
    },
    openDoc: (kind, id) => openDoc(kind, id),
    closeDoc: vi.fn(),
    bringDocToFront: vi.fn(),
    showHandoutForm: vi.fn(),
    toggleHandoutVisibility: vi.fn(),
    deleteHandout: vi.fn(),
    showPageForm: vi.fn(),
    togglePageVisibility: vi.fn(),
    deletePage: vi.fn(),
    _toast: vi.fn(),
  };
}

describe('5B: Handouts & Pages edit, hide, and delete controls in FloatingDoc', () => {
  let host;

  beforeEach(() => {
    closeAllDocs();
    host = document.createElement('div');
    document.body.appendChild(host);
  });

  afterEach(() => {
    cleanup();
    render(null, host);
    host.remove();
    closeAllDocs();
    handoutsSignal.value = new Map();
    pagesSignal.value = new Map();
    lookSignal.value = LOOKS.TABLE;
  });

  it('leaves a press on Close to the button, which a captured pointer would never reach', () => {
    const ui = /** @type {any} */ (makeUi({ handouts: new Map([['ho-1', { title: 'Letter', content: 'Dear all' }]]) }));
    act(() => { render(h(FloatingDocs, { ui }), host); });
    act(() => { openDoc('handout', 'ho-1'); });
    const header = host.querySelector('.floating-doc__header');
    header.setPointerCapture = vi.fn();
    fireEvent.pointerDown(host.querySelector('.floating-doc__title'), { button: 0 });
    expect(header.setPointerCapture).toHaveBeenCalledOnce();
    fireEvent.pointerDown(host.querySelector('.floating-doc__close'), { button: 0 });
    expect(header.setPointerCapture).toHaveBeenCalledOnce();
  });

  it('shows and takes back a handout in the Table look, as the GM screen does', async () => {
    const handouts = new Map([['ho-1', { title: 'Letter', content: 'Dear all' }]]);
    const gmUi = /** @type {any} */ (makeUi({ isGM: true, handouts }));
    gmUi.state.updateHandout = vi.fn(async () => {});
    gmUi._log = vi.fn();
    gmUi.chat = { announceMessage: vi.fn(async () => true) };
    act(() => { render(h(FloatingDocs, { ui: gmUi }), host); });
    act(() => { openDoc('handout', 'ho-1'); });
    const named = (text) => [...host.querySelectorAll('button')].find((b) => b.textContent === text);
    expect(named('Show to players')).toBeUndefined();
    fireEvent.click(named('Show'));
    await waitFor(() => expect(gmUi.chat.announceMessage).toHaveBeenCalledWith('The GM shows [[Letter]].'));
    expect(gmUi.state.updateHandout).toHaveBeenCalledWith('ho-1', expect.objectContaining({ visible_to_players: true }));
    expect(gmUi.toggleHandoutVisibility).not.toHaveBeenCalled();

    handouts.set('ho-1', { title: 'Letter', content: 'Dear all', visible_to_players: true });
    handoutsSignal.value = new Map(handouts);
    await act(async () => {});
    fireEvent.click(named('Take back'));
    await waitFor(() => expect(gmUi.state.updateHandout).toHaveBeenLastCalledWith('ho-1', expect.objectContaining({ visible_to_players: false, given_to: null })));
  });

  it('wires Edit, Hide/Show, and Delete for GM handouts and hides them for players', () => {
    lookSignal.value = LOOKS.CLASSIC;
    const handouts = new Map([
      ['ho-1', { title: 'Town Map Note', content: 'Meet at dusk.', visible_to_players: true }],
    ]);
    const gmUi = makeUi({ isGM: true, handouts });
    act(() => {
      render(h(FloatingDocs, { ui: gmUi }), host);
    });
    act(() => {
      openDoc('handout', 'ho-1');
    });

    const editBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Edit');
    const visBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Hide from players');
    const delBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Delete');

    expect(editBtn).toBeTruthy();
    expect(visBtn).toBeTruthy();
    expect(delBtn).toBeTruthy();
    expect(delBtn.className).toContain('dbt--danger');

    fireEvent.click(editBtn);
    expect(gmUi.showHandoutForm).toHaveBeenCalledWith('ho-1');
    fireEvent.click(visBtn);
    expect(gmUi.toggleHandoutVisibility).toHaveBeenCalledWith('ho-1');
    fireEvent.click(delBtn);
    expect(gmUi.deleteHandout).toHaveBeenCalledWith('ho-1');

    // Player sees no GM handout controls
    const playerUi = makeUi({ isGM: false, userId: '@p1:hs', handouts });
    act(() => {
      render(h(FloatingDocs, { ui: playerUi }), host);
    });
    expect([...host.querySelectorAll('button')].some((b) => ['Edit', 'Hide from players', 'Show to players', 'Delete'].includes(b.textContent))).toBe(false);
  });

  it('wires Edit, Hide/Show, and Delete for authorized pages and respects private/read-only rules', () => {
    const pages = new Map([
      ['pg-1', { id: 'pg-1', title: 'Lore', kind: 'lore', visibility: PAGE_VISIBILITY.PLAYERS, body: 'Old lore', author: '@p1:hs', updated_at: Date.now() }],
      ['pg-priv', { id: 'pg-priv', title: 'Secret', kind: 'journal', visibility: PAGE_VISIBILITY.PRIVATE, body: 'Private', author: '@p1:hs', updated_at: Date.now() }],
    ]);

    const authorUi = makeUi({ isGM: false, userId: '@p1:hs', pages });
    act(() => {
      render(h(FloatingDocs, { ui: authorUi }), host);
    });
    act(() => {
      openDoc('page', 'pg-1');
    });

    const editBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Edit');
    const visBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Hide from players');
    const delBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Delete');

    expect(editBtn).toBeTruthy();
    expect(visBtn).toBeTruthy();
    expect(delBtn).toBeTruthy();
    expect(delBtn.className).toContain('dbt--danger');

    fireEvent.click(visBtn);
    expect(authorUi.togglePageVisibility).toHaveBeenCalledWith('pg-1');
    fireEvent.click(delBtn);
    expect(authorUi.deletePage).toHaveBeenCalledWith('pg-1');

    // Private page does not expose auto-cycle visibility toggle
    act(() => {
      closeAllDocs();
      openDoc('page', 'pg-priv');
    });
    expect([...host.querySelectorAll('button')].some((b) => b.textContent === 'Hide from players' || b.textContent === 'Show to players')).toBe(false);
    expect([...host.querySelectorAll('button')].some((b) => b.textContent === 'Delete')).toBe(true);

    // Other player cannot edit or delete
    const otherUi = makeUi({ isGM: false, userId: '@other:hs', pages });
    act(() => {
      closeAllDocs();
      render(h(FloatingDocs, { ui: otherUi }), host);
    });
    act(() => {
      openDoc('page', 'pg-1');
    });
    expect([...host.querySelectorAll('button')].some((b) => ['Edit', 'Hide from players', 'Delete'].includes(b.textContent))).toBe(false);
  });

  it('keeps FloatingDoc.jsx under 300 lines after extracting body components', () => {
    const src = readFileSync(join(process.cwd(), 'src/ui/FloatingDoc.jsx'), 'utf8');
    expect(src.split('\n').length).toBeLessThanOrEqual(300);
  });
});
