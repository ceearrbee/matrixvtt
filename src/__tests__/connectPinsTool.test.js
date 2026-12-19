/**
 * "Connect pins" map tool: click pin A, click pin B, then the path form opens.
 */
import { describe, it, expect, vi } from 'vitest';
import { connectPinAt } from '../map/actions/connect-pins.js';
import { toolGroupFor } from '../map/tool-groups.js';
import { GM_TOOLS, toolsIn } from '../ui/toolbar/map-tool-buttons.jsx';
import { TOOL_GROUPS } from '../utils/constants.js';

const pins = new Map([
  ['p1', { id: 'p1', map_id: 'a', col: 0, row: 0, label: 'Inn' }],
  ['p2', { id: 'p2', map_id: 'a', col: 3, row: 0, label: 'Bridge' }],
  ['p3', { id: 'p3', map_id: 'b', col: 0, row: 0, label: 'Elsewhere' }],
]);

function makeMr({ gm = true } = {}) {
  return {
    state: { isGM: () => gm, activeMapId: 'a', map: { cell_px: 40 }, pins },
    showPathForm: vi.fn(),
    _ui: { _toast: vi.fn() },
  };
}

// Cell centres at 40px cells: p1 (20,20), p2 (140,20).
describe('connectPinAt', () => {
  it('remembers the first pin and says what to do next', () => {
    const mr = makeMr();
    connectPinAt(mr, 20, 20);
    expect(mr._connectFrom).toBe('p1');
    expect(mr._ui._toast).toHaveBeenCalledWith('Now click the pin to connect it to.', 'info');
    expect(mr.showPathForm).not.toHaveBeenCalled();
  });

  it('opens the path form on the second pin and forgets the first', () => {
    const mr = makeMr();
    connectPinAt(mr, 20, 20);
    connectPinAt(mr, 140, 20);
    expect(mr.showPathForm).toHaveBeenCalledWith('p1', 'p2');
    expect(mr._connectFrom).toBeNull();
  });

  it('ignores a second click on the same pin', () => {
    const mr = makeMr();
    connectPinAt(mr, 20, 20);
    connectPinAt(mr, 20, 20);
    expect(mr.showPathForm).not.toHaveBeenCalled();
    expect(mr._connectFrom).toBe('p1');
  });

  it('cancels when the click lands on bare map', () => {
    const mr = makeMr();
    connectPinAt(mr, 20, 20);
    connectPinAt(mr, 300, 300);
    expect(mr._connectFrom).toBeNull();
    expect(mr.showPathForm).not.toHaveBeenCalled();
  });

  it('only sees pins on the open map', () => {
    const mr = makeMr();
    mr.state.activeMapId = 'z';
    connectPinAt(mr, 20, 20);
    expect(mr._connectFrom).toBeFalsy();
  });

  it('does nothing for a player', () => {
    const mr = makeMr({ gm: false });
    connectPinAt(mr, 20, 20);
    expect(mr._connectFrom).toBeFalsy();
  });
});

describe('connect tool registration', () => {
  it('sits in the GM tool group', () => {
    expect(toolGroupFor('connect')).toBe(TOOL_GROUPS.GM);
    expect(GM_TOOLS.some((t) => t?.[0] === 'connect')).toBe(true);
    expect(toolsIn(TOOL_GROUPS.GM, true).some((t) => (t.tuple ?? t)[0] === 'connect')).toBe(true);
    expect(toolsIn(TOOL_GROUPS.GM, false).some((t) => (t.tuple ?? t)[0] === 'connect')).toBe(false);
  });
});
