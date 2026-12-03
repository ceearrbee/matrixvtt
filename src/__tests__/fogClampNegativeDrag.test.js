/**
 * Fog area selection clamps to map bounds.
 *
 * A drag starting past the panned origin produces negative world coords;
 * without clamping the resulting fog cell keys looked like "-1,5" -
 * legal storage but a data quirk that downstream readers don't expect.
 */
import { describe, it, expect, vi } from 'vitest';
import { completeAreaSelection } from '../map/actions/marquee.js';

function makeMr({ start, current, mode = 'reveal' }) {
  return {
    areaSelectionMode: mode,
    areaSelectionStart: start,
    areaSelectionCurrent: current,
    state: {
      map: { cell_px: 40, width_cells: 5, height_cells: 5 },
      fog: { revealed: [] },
      updateFog: vi.fn().mockResolvedValue(),
    },
    render: vi.fn(),
  };
}

function keysFromCall(mr) {
  const last = mr.state.updateFog.mock.calls.at(-1);
  return last ? Array.from(last[0]?.revealed || []).sort() : [];
}

function cellKeys(cols, rows) {
  const keys = [];
  for (const r of rows) for (const c of cols) keys.push(`${c},${r}`);
  return keys.sort();
}

describe('fog area selection clamps to map bounds', () => {
  it('drag starting past the panned origin reveals from cell 0,0 with no negative keys', async () => {
    const mr = makeMr({ start: { x: -120, y: -200 }, current: { x: 80, y: 80 } });
    await completeAreaSelection(mr);
    expect(keysFromCall(mr)).toEqual(cellKeys([0, 1, 2], [0, 1, 2]));
  });

  it('drag past the bottom-right edge clamps to the last in-bounds cell', async () => {
    const mr = makeMr({ start: { x: 80, y: 80 }, current: { x: 9999, y: 9999 } });
    await completeAreaSelection(mr);
    expect(keysFromCall(mr)).toEqual(cellKeys([2, 3, 4], [2, 3, 4]));
  });
});
