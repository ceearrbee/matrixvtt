/** Search and the open papers show a page only to those who may read it. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { showCommandPalette } from '../ui/command-palette.js';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { FloatingDocs, openDoc, closeAllDocs } from '../ui/FloatingDoc.jsx';
import { PAGE_VISIBILITY } from '../utils/constants.js';

const GM = '@gm:m';
const MARA = '@mara:m';
const page = (id, title, visibility, author) => [id, { id, title, visibility, author, kind: 'journal', body: `Body of ${title}`, updated_at: 0 }];
const PAGES = [
  page('p-gm', 'Secret plot', PAGE_VISIBILITY.GM, GM),
  page('p-mara', 'Diary of Mara', PAGE_VISIBILITY.PRIVATE, MARA),
  page('p-all', 'House rules', PAGE_VISIBILITY.PLAYERS, GM),
];
const READABLE = [[GM, ['Secret plot', 'House rules']], [MARA, ['Diary of Mara', 'House rules']], ['@pip:m', ['House rules']]];

function makeUi(me) {
  const collections = Object.fromEntries(['tokens', 'characters', 'npcs', 'items', 'spells', 'handouts', 'maps', 'tables', 'pins'].map((k) => [k, new Map()]));
  return /** @type {any} */ ({
    state: { ...collections, pages: new Map(PAGES), isGM: () => me === GM, userId: me, widgetManager: { userId: me }, powerLevels: { users: { [GM]: 100 } } },
    openDoc, closeDoc: vi.fn(), bringDocToFront: vi.fn(), _toast: vi.fn(),
  });
}
const titlesIn = (text) => PAGES.map(([, p]) => p.title).filter((title) => text.includes(title));

afterEach(() => { closeAllOpenModals(); closeAllDocs(); cleanup(); });

describe('who can read a page', () => {
  it.each(READABLE)('search lists for %s only %j', (me, titles) => {
    showCommandPalette(makeUi(me));
    const found = PAGES.map(([, p]) => p.title).filter((title) => {
      fireEvent.input(document.getElementById('cp-input'), { target: { value: title } });
      return [...document.querySelectorAll('.cp-row__name')].some((row) => row.textContent === title);
    });
    expect(found).toEqual(titles);
  });

  it.each(READABLE)('opens for %s only %j', (me, titles) => {
    for (const [id] of PAGES) openDoc('page', id);
    const { container } = render(h(FloatingDocs, { ui: makeUi(me) }));
    expect(titlesIn(container.textContent)).toEqual(titles);
  });
});
