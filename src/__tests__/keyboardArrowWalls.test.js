import { describe, it, expect, vi, afterEach } from 'vitest';
import { setupKeyboard } from '../map/input/keyboard.js';
import { VTTError, ErrorType } from '../utils/errorHandling.js';

function fakeMr({ canMove = true, blocked = false } = {}) {
  const tokens = new Map([['t1', { id: 't1', col: 3, row: 5, name: 'Aria' }]]);
  return {
    selectedToken: 't1',
    selectedTokenIds: new Set(['t1']),
    _moveMode: false,
    state: {
      map: { cell_px: 40, width_cells: 20, height_cells: 20 },
      tokens,
      canMoveToken: () => canMove,
      updateToken: vi.fn().mockResolvedValue(undefined),
      updateTokenPosition: blocked
        ? vi.fn().mockRejectedValue(new VTTError(ErrorType.WALL_BLOCKED, 'Blocked by wall'))
        : vi.fn().mockResolvedValue(undefined),
    },
    render: vi.fn(),
  };
}

function press(key) {
  document.dispatchEvent(new KeyboardEvent('keydown', { key }));
}

describe('arrow keys on one selected token', () => {
  let teardown;
  afterEach(() => teardown?.());

  it('moves through the wall-checked position writer', async () => {
    const mr = fakeMr();
    teardown = setupKeyboard(mr);
    press('ArrowRight');
    await vi.waitFor(() => expect(mr.state.updateTokenPosition).toHaveBeenCalledWith('t1', 4, 5));
    expect(mr.state.updateToken).not.toHaveBeenCalled();
  });

  it('does not move a token the viewer may not move', async () => {
    const mr = fakeMr({ canMove: false });
    teardown = setupKeyboard(mr);
    press('ArrowRight');
    await new Promise((r) => setTimeout(r, 0));
    expect(mr.state.updateTokenPosition).not.toHaveBeenCalled();
    expect(mr.state.updateToken).not.toHaveBeenCalled();
  });

  it('announces a move a wall blocks', async () => {
    const mr = fakeMr({ blocked: true });
    teardown = setupKeyboard(mr);
    press('ArrowRight');
    await vi.waitFor(() => {
      expect(document.getElementById('map-live-region')?.textContent).toMatch(/wall/i);
    });
  });
});
