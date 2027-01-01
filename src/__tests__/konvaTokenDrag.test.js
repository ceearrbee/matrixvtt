import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import Konva from 'konva';
import { enableTokenDrag } from '../map/input/token-drag.js';
import { toast } from '../ui/notifications.js';
import { VTTError, ErrorType } from '../utils/errorHandling.js';

import { activeMapIdSignal, mapsSignal, pinsSignal } from '../state/signals.js';
import { asksSignal } from '../state/ui-signals.js';

vi.mock('../ui/notifications.js', () => ({ toast: vi.fn() }));

beforeAll(() => {
  if (HTMLCanvasElement.prototype.getContext.__stubbed) return;
  const make2d = () => new Proxy({
    canvas: null,
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    measureText: () => ({ width: 0 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    createPattern: () => ({}),
  }, {
    get(t, p) { return p in t ? t[p] : () => undefined; },
    set(t, p, v) { t[p] = v; return true; },
  });
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (k) {
    if (k === '2d') { const c = make2d(); c.canvas = this; return c; }
    return orig ? orig.call(this, k) : null;
  };
  HTMLCanvasElement.prototype.getContext.__stubbed = true;
});

function makeRig() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const stage = new Konva.Stage({ container, width: 400, height: 300 });
  const layer = new Konva.Layer();
  stage.add(layer);
  const group = new Konva.Group({ x: 40, y: 40 });
  layer.add(group);
  const mr = {
    stage, zoom: 1, panX: 0, panY: 0,
    state: {
      map: { cell_px: 40, width_cells: 10, height_cells: 10 },
      tokens: new Map([['t1', { id: 't1', col: 1, row: 1, size: 1 }]]),
      canMoveToken: () => true,
      updateTokenPosition: vi.fn().mockResolvedValue(),
    },
    render: vi.fn(),
    requestDragFrame: vi.fn(),
  };
  return { stage, layer, group, mr, container };
}

describe('enableTokenDrag', () => {
  let rig;
  beforeEach(() => { rig = makeRig(); });
  afterEach(() => { rig.stage.destroy(); rig.container.remove(); });

  it('marks the group draggable when canMoveToken is true', () => {
    enableTokenDrag(rig.group, rig.mr, 't1');
    expect(rig.group.draggable()).toBe(true);
  });

  it('marks the group not draggable when canMoveToken is false', () => {
    rig.mr.state.canMoveToken = () => false;
    enableTokenDrag(rig.group, rig.mr, 't1');
    expect(rig.group.draggable()).toBe(false);
  });

  it('a drop on a connected map asks to travel there, and the token goes back', () => {
    const size = { width_cells: 10, height_cells: 10, cell_px: 40 };
    mapsSignal.value = new Map([['a', size], ['b', size]]);
    pinsSignal.value = new Map(/** @type {any} */ ([
      ['out', { map_id: 'a', col: 9, row: 5, target_pin_id: 'back' }],
      ['back', { map_id: 'b', col: 0, row: 5 }],
    ]));
    activeMapIdSignal.value = 'a';
    Object.assign(rig.mr.state, { isGM: () => true, widgetManager: { userId: '@gm:s' } });
    enableTokenDrag(rig.group, rig.mr, 't1');
    rig.group.fire('dragstart', {}, true);
    rig.group.position({ x: 500, y: 80 });
    rig.group.fire('dragmove', {}, true);
    rig.group.fire('dragend', {}, true);
    expect(rig.mr.state.updateTokenPosition).not.toHaveBeenCalled();
    expect(rig.mr._dragPreview).toBeNull();
    expect(rig.mr.render).toHaveBeenCalled();
    expect(asksSignal.value).toEqual([{ userId: '@gm:s', kind: 'travel', targetId: 'out' }]);
    asksSignal.value = [];
    mapsSignal.value = new Map(); pinsSignal.value = new Map(); activeMapIdSignal.value = null;
  });

  it('dragend commits a single updateTokenPosition call with the new cell', () => {
    enableTokenDrag(rig.group, rig.mr, 't1');
    rig.group.fire('dragstart', {}, true);
    rig.group.position({ x: 120, y: 80 });
    rig.group.fire('dragmove', {}, true);
    rig.group.fire('dragend', {}, true);
    expect(rig.mr.state.updateTokenPosition).toHaveBeenCalledTimes(1);
    expect(rig.mr.state.updateTokenPosition).toHaveBeenCalledWith('t1', 3, 2);
  });

  it('leaves the stored token alone while dragging so the wall check sees the start cell', () => {
    enableTokenDrag(rig.group, rig.mr, 't1');
    rig.group.fire('dragstart', {}, true);
    rig.group.position({ x: 200, y: 200 });
    rig.group.fire('dragmove', {}, true);
    expect(rig.mr.state.tokens.get('t1')).toMatchObject({ col: 1, row: 1 });
    rig.group.fire('dragend', {}, true);
    expect(rig.mr.state.updateTokenPosition).toHaveBeenCalledWith('t1', 5, 5);
  });

  it('snaps back and says why when a wall blocks the drop', async () => {
    rig.mr.state.updateTokenPosition = vi.fn().mockRejectedValue(new VTTError(ErrorType.WALL_BLOCKED, 'any wording'));
    enableTokenDrag(rig.group, rig.mr, 't1');
    rig.group.fire('dragstart', {}, true);
    rig.group.position({ x: 200, y: 200 });
    rig.group.fire('dragmove', {}, true);
    rig.group.fire('dragend', {}, true);
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith(null, 'A wall is in the way.', 'info'));
    expect(rig.mr.render).toHaveBeenCalled();
    expect(rig.mr.state.tokens.get('t1')).toMatchObject({ col: 1, row: 1 });
  });

  it('carries the rest of a selection as a preview without touching their stored cells', () => {
    rig.mr.state.tokens.set('t2', { id: 't2', col: 4, row: 4, size: 1 });
    rig.mr.selectedTokenIds = new Set(['t1', 't2']);
    enableTokenDrag(rig.group, rig.mr, 't1');
    rig.group.fire('dragstart', {}, true);
    rig.group.position({ x: 120, y: 80 });
    rig.group.fire('dragmove', {}, true);
    expect(rig.mr.state.tokens.get('t2')).toMatchObject({ col: 4, row: 4 });
    expect(rig.mr._dragPreview.get('t2')).toEqual({ col: 6, row: 5 });
  });

  it('writes nothing when the token is dropped on its own cell', () => {
    enableTokenDrag(rig.group, rig.mr, 't1');
    rig.group.fire('dragstart', {}, true);
    rig.group.position({ x: 50, y: 50 });
    rig.group.fire('dragmove', {}, true);
    rig.group.fire('dragend', {}, true);
    expect(rig.mr.state.updateTokenPosition).not.toHaveBeenCalled();
    expect(rig.mr.render).toHaveBeenCalled();
  });
});
