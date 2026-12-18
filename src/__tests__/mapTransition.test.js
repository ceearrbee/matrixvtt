/**
 * `[[map:<id>]]` wikilinks resolve to an anchor; clicking it lets the GM
 * look at the map alone.
 */
import { describe, it, expect, vi } from 'vitest';
import { renderWikilinks } from '../utils/wikilinks.js';
import { dispatchMapWikilink } from '../ui/maps/wikilink.js';

describe('renderWikilinks - map references', () => {
  const maps = new Map([
    ['map-1', { name: 'Goblin Camp' }],
    ['map-2', { name: 'The Docks' }],
  ]);

  it('resolves a known map reference to a data-map-id anchor', () => {
    const html = renderWikilinks('Head to [[map:map-1]].', new Map(), null, { maps });
    expect(html).toBe(
      'Head to <a href="#" data-map-id="map-1" class="wikilink wikilink--map">Goblin Camp</a>.',
    );
  });

  it('ignores an unknown map id and renders a broken span', () => {
    const html = renderWikilinks('Head to [[map:map-missing]].', new Map(), null, { maps });
    expect(html).toBe('Head to <span class="wikilink wikilink--broken">map:map-missing</span>.');
  });

  it('escapes the map name', () => {
    const html = renderWikilinks('[[map:map-3]]', new Map(), null, {
      maps: new Map([['map-3', { name: '<script>' }]]),
    });
    expect(html).toContain('&lt;script&gt;');
  });
});

function makeLink(mapId) {
  return { getAttribute: (name) => (name === 'data-map-id' ? mapId : null) };
}

describe('dispatchMapWikilink', () => {
  it('lets the GM look at the linked map without showing it to players', () => {
    const previewMap = vi.fn();
    const switchMap = vi.fn();
    const ui = { state: { previewMap, switchMap } };
    const consumed = dispatchMapWikilink(ui, makeLink('map-1'));
    expect(consumed).toBe(true);
    expect(previewMap).toHaveBeenCalledWith('map-1');
    expect(switchMap).not.toHaveBeenCalled();
  });

  it('does nothing and reports unconsumed when the link has no map id', () => {
    const previewMap = vi.fn();
    const ui = { state: { previewMap } };
    const consumed = dispatchMapWikilink(ui, makeLink(null));
    expect(consumed).toBe(false);
    expect(previewMap).not.toHaveBeenCalled();
  });
});
