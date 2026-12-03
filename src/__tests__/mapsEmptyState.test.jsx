/**
 * The Maps window right pane asks the GM to create or import a map
 * when nothing is selected, instead of the flat "Select a map to edit".
 */
import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/preact';
import { h } from 'preact';
import { MapFormPanel } from '../ui/MapForm.jsx';

const makeUi = (isGM = true) => ({
  state: { isGM: () => isGM, settings: {} },
  importUvttFile: vi.fn(),
});

function mount({ ui = makeUi(), hasMaps = false, onNew = () => {} } = {}) {
  return render(h(MapFormPanel, {
    ui, selectedMap: null, isNewMode: false, selectedId: null, hasMaps,
    onSaved: () => {}, onCancel: () => {}, onNew, submit: () => {},
  }));
}

describe('Maps window empty right pane', () => {
  it('asks the GM to create or import a map when there are no maps', () => {
    const { container } = mount();
    expect(container.querySelector('.map-form-empty h3').textContent).toBe('Create or import a map');
    expect(container.textContent).not.toMatch(/select a map to edit/i);
  });

  it('keeps the same call to action when maps exist but none is selected', () => {
    const { container } = mount({ hasMaps: true });
    expect(container.querySelector('.map-form-empty h3').textContent).toBe('Create or import a map');
    expect(container.textContent).toMatch(/pick a map on the left to edit it/i);
  });

  it('starts a new map from the button', () => {
    const onNew = vi.fn();
    const { getByRole } = mount({ onNew });
    fireEvent.click(getByRole('button', { name: 'New map' }));
    expect(onNew).toHaveBeenCalledTimes(1);
  });

  it('imports a map file through the existing UVTT import', () => {
    const ui = makeUi();
    const { container, getByRole } = mount({ ui });
    expect(getByRole('button', { name: 'Import map file' })).toBeTruthy();
    const input = container.querySelector('input[type="file"]');
    const file = new File(['{}'], 'cave.dd2vtt');
    fireEvent.change(input, { target: { files: [file] } });
    expect(ui.importUvttFile).toHaveBeenCalledWith(file);
  });

  it('still says View only to a player', () => {
    const { container, queryByRole } = mount({ ui: makeUi(false) });
    expect(container.textContent).toBe('View only');
    expect(queryByRole('button', { name: 'New map' })).toBeNull();
  });
});
