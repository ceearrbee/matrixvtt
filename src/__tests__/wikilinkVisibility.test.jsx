/** A wikilink resolves only what the palette lets the reader find, so a link never names what a search hides. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import { resolveWikiTokens } from '../ui/wikilink-refs.js';
import { FloatingDocs, openDoc, closeAllDocs, handleWikilinkClick } from '../ui/FloatingDoc.jsx';
import { PAGE_VISIBILITY } from '../utils/constants.js';

const GM = '@gm:m';
const MARA = '@mara:m';

function makeUi(me) {
  const empty = () => new Map();
  return /** @type {any} */ ({
    state: {
      isGM: () => me === GM, userId: me, widgetManager: { userId: me },
      powerLevels: { users: { [GM]: 100 } },
      characters: new Map([['c1', { id: 'c1', name: 'Mara', inventory_ids: ['i-held'] }]]),
      npcs: new Map([
        ['n-boss', { id: 'n-boss', name: 'Orc War Boss' }],
        ['n-wolf', { id: 'n-wolf', name: 'Pet wolf', controlled_by: MARA }],
      ]),
      items: new Map([['i-held', { id: 'i-held', name: 'Rope' }], ['i-loose', { id: 'i-loose', name: 'Crown' }]]),
      spells: new Map([['s1', { id: 's1', name: 'Light' }]]),
      maps: new Map([['m2', { id: 'm2', name: 'Hidden vault' }]]),
      pages: new Map([
        ['p-gm', { id: 'p-gm', title: 'GM Page', visibility: PAGE_VISIBILITY.GM, author: GM, kind: 'journal', body: '', updated_at: 0 }],
        ['p-all', { id: 'p-all', title: 'House rules', visibility: PAGE_VISIBILITY.PLAYERS, author: GM, kind: 'journal', body: '', updated_at: 0 }],
      ]),
      handouts: new Map([['h-1', { id: 'h-1', title: 'Notice', content: 'See [[GM Page]] and [[House rules]] and [[map:m2]].', visible_to_players: true }]]),
      tables: empty(), tokens: empty(),
    },
    showNPCPreview: vi.fn(), showItemPreview: vi.fn(), showCharacterPreview: vi.fn(),
    openDoc, closeDoc: vi.fn(), bringDocToFront: vi.fn(), _toast: vi.fn(),
  });
}

const NO_FALLBACK = { fallback: false };
const linked = (html, attr) => html.includes(attr);

afterEach(() => { closeAllDocs(); cleanup(); });

describe('wikilinks for a player', () => {
  it('name no map, which search never lists for them', () => {
    expect(linked(resolveWikiTokens('[[map:m2]]', makeUi(MARA), NO_FALLBACK), 'data-map-id')).toBe(false);
    expect(resolveWikiTokens('[[map:m2]]', makeUi(MARA), NO_FALLBACK)).toContain('wikilink--broken');
    expect(linked(resolveWikiTokens('[[map:m2]]', makeUi(GM), NO_FALLBACK), 'data-map-id="m2"')).toBe(true);
  });

  it('open only the creatures they control', () => {
    const ui = makeUi(MARA);
    expect(resolveWikiTokens('[[npc:n-boss]]', ui, NO_FALLBACK)).not.toContain('data-preview-id');
    expect(resolveWikiTokens('[[npc:n-wolf]]', ui, NO_FALLBACK)).toContain('data-preview-id="n-wolf"');
    expect(resolveWikiTokens('[[npc:n-boss]]', makeUi(GM), NO_FALLBACK)).toContain('data-preview-id="n-boss"');
  });

  it('open only items a character carries', () => {
    const ui = makeUi(MARA);
    expect(resolveWikiTokens('[[item:i-loose]]', ui, NO_FALLBACK)).not.toContain('data-preview-id');
    expect(resolveWikiTokens('[[item:i-held]]', ui, NO_FALLBACK)).toContain('data-preview-id="i-held"');
    expect(resolveWikiTokens('[[item:i-loose]]', makeUi(GM), NO_FALLBACK)).toContain('data-preview-id="i-loose"');
  });

  it('still open characters and spells', () => {
    const ui = makeUi(MARA);
    expect(resolveWikiTokens('[[char:c1]]', ui, NO_FALLBACK)).toContain('data-preview-id="c1"');
    expect(resolveWikiTokens('[[spell:s1]]', ui, NO_FALLBACK)).toContain('data-preview-id="s1"');
  });

  it('read a page they may not open as a dead link, the same as a title that does not exist', () => {
    const html = (me) => {
      openDoc('handout', 'h-1');
      const { container, unmount } = render(h(FloatingDocs, { ui: makeUi(me) }));
      const out = container.querySelector('.floating-doc__markdown').innerHTML;
      unmount();
      closeAllDocs();
      return out;
    };
    const player = html(MARA);
    expect(player).not.toContain('data-page-id="p-gm"');
    expect(player).toContain('data-page-id="p-all"');
    expect(player).not.toContain('data-map-id');
    expect(html(GM)).toContain('data-page-id="p-gm"');
  });
});

describe('a preview link in fallback mode', () => {
  const click = (ui, kind, id) => {
    const link = document.createElement('a');
    link.className = 'wikilink';
    link.setAttribute('data-preview-kind', kind);
    link.setAttribute('data-preview-id', id);
    document.body.appendChild(link);
    handleWikilinkClick(ui, { target: link, preventDefault: () => {} });
    link.remove();
  };

  it('opens no creature or item the player cannot find', () => {
    const ui = makeUi(MARA);
    click(ui, 'npc', 'n-boss');
    click(ui, 'item', 'i-loose');
    expect(ui.showNPCPreview).not.toHaveBeenCalled();
    expect(ui.showItemPreview).not.toHaveBeenCalled();
    click(ui, 'npc', 'n-wolf');
    click(ui, 'item', 'i-held');
    expect(ui.showNPCPreview).toHaveBeenCalledWith('n-wolf');
    expect(ui.showItemPreview).toHaveBeenCalledWith('i-held');
  });

  it('opens everything for the GM', () => {
    const ui = makeUi(GM);
    click(ui, 'npc', 'n-boss');
    expect(ui.showNPCPreview).toHaveBeenCalledWith('n-boss');
  });
});
