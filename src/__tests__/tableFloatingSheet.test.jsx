/** The sheet: it floats, moves by pointer and by arrow keys, and leaves the table in use. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { globSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';

vi.mock('../ui/RightCompanion.jsx', () => ({ RightCompanion: () => h('button', null, 'Inside') }));

const { sheetPlace } = await import('../ui/table/sheet-place.js');

const ROOM = { left: 180, right: 900, top: 30 };
const PANEL = { width: 350 };

describe('where the sheet opens', () => {
  it('lies to the right of a token that leaves room there', () => {
    expect(sheetPlace(PANEL, ROOM, { x: 300, y: 200, r: 20 })).toEqual({ x: 336, y: 30 });
  });

  it('lies to the left of a token near the right edge', () => {
    expect(sheetPlace(PANEL, ROOM, { x: 800, y: 200, r: 20 })).toEqual({ x: 414, y: 30 });
  });

  it('lies at the right edge with no token', () => {
    expect(sheetPlace(PANEL, ROOM, null)).toEqual({ x: 550, y: 30 });
  });

  it('hides as little of the token as it can when neither side has room', () => {
    expect(sheetPlace({ width: 500 }, ROOM, { x: 500, y: 200, r: 20 })).toEqual({ x: 400, y: 30 });
    expect(sheetPlace({ width: 500 }, ROOM, { x: 600, y: 200, r: 20 })).toEqual({ x: 180, y: 30 });
  });
});

describe('the floating sheet', () => {
  let FullSheet;
  const ui = /** @type {any} */ ({ state: { tokens: new Map(), selectedToken: null, map: null, getCurrentCharacter: () => ({ id: 'c-1' }) } });
  const at = (panel) => [panel.style.left, panel.style.top];
  const size = (width, height) => { window.innerWidth = width; window.innerHeight = height; };

  function mount(props = {}) {
    const view = render(h('div', null, [h('button', { id: 'outside' }, 'Outside'), h(FullSheet, { ui, ...props })]));
    const panel = /** @type {HTMLElement} */ (view.container.querySelector('.full-sheet'));
    return { panel, handle: view.queryByRole('button', { name: /^Drag to move/ }), ...view };
  }

  // The place the user chose lives in the module until a reload.
  beforeEach(async () => {
    vi.resetModules();
    ({ FullSheet } = await import('../ui/table/FullSheet.jsx'));
    size(1280, 800);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(350);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(500);
  });
  afterEach(() => { cleanup(); size(1024, 768); vi.restoreAllMocks(); });

  it('is not modal, and the focus can leave it', () => {
    const { panel, container } = mount();
    expect(panel.getAttribute('role')).toBe('dialog');
    expect(panel.hasAttribute('aria-modal')).toBe(false);
    const outside = /** @type {HTMLElement} */ (container.querySelector('#outside'));
    outside.focus();
    fireEvent.focusIn(outside);
    expect(document.activeElement).toBe(outside);
  });

  it('moves by the arrow keys on its handle, and stops at the edge of the window', () => {
    const { panel, handle } = mount();
    const [left, top] = at(panel).map(parseFloat);
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    fireEvent.keyDown(handle, { key: 'ArrowDown' });
    expect(at(panel)).toEqual([`${left - 16}px`, `${top + 16}px`]);
    for (let i = 0; i < 100; i++) fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(panel.style.left).toBe('0px');
  });

  it('follows the pointer from its handle', () => {
    const { panel, handle } = mount();
    panel.getBoundingClientRect = () => /** @type {any} */ ({ left: 500, top: 100 });
    fireEvent.pointerDown(handle, { button: 0, clientX: 510, clientY: 105 });
    fireEvent.pointerMove(handle, { clientX: 310, clientY: 155 });
    expect(at(panel)).toEqual(['300px', '150px']);
    fireEvent.pointerUp(handle);
    fireEvent.pointerMove(handle, { clientX: 10, clientY: 10 });
    expect(at(panel)).toEqual(['300px', '150px']);
  });

  it('comes back into view when the window shrinks', () => {
    const { panel, handle } = mount();
    for (let i = 0; i < 100; i++) fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(panel.style.left).toBe('930px');
    size(900, 600);
    fireEvent(window, new Event('resize'));
    expect(panel.style.left).toBe('550px');
  });

  it('opens again where it was left', () => {
    const { panel, handle, unmount } = mount();
    fireEvent.keyDown(handle, { key: 'ArrowDown' });
    const left = at(panel);
    unmount();
    expect(at(mount().panel)).toEqual(left);
  });

  it('lies still on a phone, where the buttons at the foot stay in use', () => {
    const { panel, handle } = mount({ phone: true });
    expect(handle).toBeNull();
    expect(at(panel)).toEqual(['', '']);
    expect(panel.getAttribute('aria-modal')).toBeNull();
  });
});

describe('the notes of a creature', () => {
  const rulesets = globSync('src/content/rulesets/*.json').map((path) => [basename(path, '.json'), JSON.parse(readFileSync(path, 'utf8'))]);

  it.each(rulesets)('are on its sheet in %s', (_name, ruleset) => {
    const { sections } = ruleset.npc_sheet ?? ruleset.character_sheet;
    expect(sections.map((s) => s.kind)).toContain('notes');
  });
});
