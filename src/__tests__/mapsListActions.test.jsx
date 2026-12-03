// Map rows offer a visible "Make active" button to the GM, and every row button names its map.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent, screen } from '@testing-library/preact';
import { MapsList } from '../ui/MapsList.jsx';

vi.mock('../ui/library/SaveToLibraryButton.jsx', () => ({ SaveToLibraryButton: () => null }));

afterEach(cleanup);

const MAPS = [
  ['m1', { name: 'Cellar', width_cells: 10, height_cells: 10 }],
  ['m2', { name: 'Tower', width_cells: 20, height_cells: 20 }],
];

function renderList({ isGM = true } = {}) {
  const props = {
    ui: {}, maps: MAPS, selectedId: null, activeId: 'm1', isGM,
    onSelect: vi.fn(), onOpen: vi.fn(), onDuplicate: vi.fn(), onDelete: vi.fn(), onNew: vi.fn(),
  };
  render(h(MapsList, props));
  return props;
}

describe('MapsList row actions', () => {
  it('makes an inactive map active from a visible button', () => {
    const props = renderList();
    fireEvent.click(screen.getByRole('button', { name: 'Make Tower active' }));
    expect(props.onOpen).toHaveBeenCalledWith('m2');
    expect(screen.queryByRole('button', { name: 'Make Cellar active' })).toBeNull();
  });

  it('names the map on duplicate and delete', () => {
    const props = renderList();
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate Tower' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Tower' }));
    expect(props.onDuplicate).toHaveBeenCalledWith('m2');
    expect(props.onDelete).toHaveBeenCalledWith('m2');
  });

  it('shows players no map actions', () => {
    renderList({ isGM: false });
    expect(screen.queryByRole('button', { name: /active|Duplicate|Delete/ })).toBeNull();
  });
});
