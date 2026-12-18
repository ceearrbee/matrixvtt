// Map lists show the GM a picture of each map. Players get none: it would spoil maps not shown yet.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { MapThumb, thumbSource } from '../ui/maps/MapThumb.jsx';
import { MapsList } from '../ui/MapsList.jsx';

vi.mock('../ui/library/SaveToLibraryButton.jsx', () => ({ SaveToLibraryButton: () => null }));

afterEach(cleanup);

const IMAGE = 'https://x/cave.png';
const layer = (id, extra = {}) => ({ id, image_url: `https://x/${id}.png`, visible: true, opacity: 1, ...extra });

describe('thumbSource', () => {
  it('uses the map image', () => {
    expect(thumbSource({ image_url: IMAGE, layers: [] })).toEqual({ kind: 'image', url: IMAGE });
  });

  it('skips hidden and GM-only layers', () => {
    const layers = [layer('off', { visible: false }), layer('secret', { gm_only: true }), layer('floor')];
    expect(thumbSource({ layers }).url).toBe('https://x/floor.png');
  });

  it('uses the tile, then the generated layout, then a bare grid', () => {
    expect(thumbSource({ background: { kind: 'tile', tile: 'grass' } })).toMatchObject({ kind: 'tile', url: expect.stringContaining('grass.webp') });
    expect(thumbSource({ background: { kind: 'generated', generator: 'dungeon', seed: 'a1' } }).kind).toBe('generated');
    expect(thumbSource({}).kind).toBe('grid');
  });
});

describe('MapThumb', () => {
  it('is decoration beside the map name', () => {
    const { container } = render(h(MapThumb, { map: { image_url: IMAGE } }));
    expect(container.querySelector('img.map-thumb').getAttribute('src')).toBe(IMAGE);
    expect(container.querySelector('img.map-thumb').getAttribute('alt')).toBe('');
  });

  it('says so when the image fails to load', () => {
    const { container } = render(h(MapThumb, { map: { image_url: IMAGE } }));
    fireEvent.error(container.querySelector('img.map-thumb'));
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.map-thumb').textContent).toBe('Image failed');
  });

  it.each([[true, 1], [false, 0]])('in the map list with isGM %s draws %i pictures', (isGM, count) => {
    const maps = [['m1', { name: 'Cave', width_cells: 10, height_cells: 10, image_url: IMAGE }]];
    const { container } = render(h(MapsList, { ui: {}, maps, selectedId: null, activeId: 'm1', isGM }));
    expect(container.querySelectorAll('.map-thumb')).toHaveLength(count);
  });

  it('says what a map is drawn from', () => {
    const size = { width_cells: 10, height_cells: 10 };
    const maps = [['m1', { ...size, name: 'Hall', background: { kind: 'tile', tile: 'grass' } }], ['m2', { ...size, name: 'Blank' }]];
    const { container } = render(h(MapsList, { ui: {}, maps, selectedId: null, activeId: 'm1', isGM: true }));
    expect([...container.querySelectorAll('.map-list-item__meta')].map((el) => el.textContent))
      .toEqual(['10×10 · texture', '10×10 · grid only']);
  });
});
