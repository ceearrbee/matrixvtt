/** Going to a connected map slides the view across, any other map fades in, and a GM can bring everyone to a place. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { bringEveryoneTo, bringEveryoneToView, canBringEveryone } from '../map/actions/bring-everyone.js';
import { MapRenderer } from '../map-renderer.js';
import { handleTimelineEvent } from '../chat/timeline-intake.js';
import { placeBesideMap, glideTo, slideFrom, fadeIn } from '../map/view-slide.js';
import { copyImage, mapImage } from '../map/layers/image-cache.js';
import { showMapContextMenu } from '../map/context-menus.js';
import { buildPaletteCommands } from '../ui/palette-commands.js';
import { activeMapIdSignal, mapsSignal, pinsSignal } from '../state/signals.js';
import { EVENT_TYPES } from '../utils/constants.js';

const frames = vi.hoisted(() => []);
vi.mock('konva', () => ({
  default: {
    Animation: class {
      constructor(step, layers) { Object.assign(this, { step, layers }); }
      start() { frames.push(this); }
      stop() { frames.splice(frames.indexOf(this), 1); }
    },
  },
}));
/** Runs what is moving, with this much time passed since its start. */
const at = (time) => [...frames].forEach((animation) => animation.step({ time }));

const map = (id, cell_px = 40) => ({ id, name: id, width_cells: 10, height_cells: 10, cell_px });
let mr;
const viewNow = () => ({ zoom: mr.zoom, panX: mr.panX, panY: mr.panY });

beforeEach(() => {
  frames.length = 0;
  mapsSignal.value = new Map([['a', map('a')], ['b', map('b', 80)], ['c', map('c')]]);
  pinsSignal.value = new Map([
    ['out', { map_id: 'a', col: 9, row: 5, target_pin_id: 'back' }],
    ['back', { map_id: 'b', col: 0, row: 5, target_pin_id: 'out' }],
  ]);
  activeMapIdSignal.value = 'b';
  mr = {
    zoom: 1, panX: 0, panY: 0, view: { x: 0, y: 0, width: 800, height: 600 },
    stage: { content: { animate: vi.fn() }, getLayers: () => ['every layer'], scaleX() {}, scaleY() {}, x() {}, y() {} }, _colors: {},
    renderPanFrame: vi.fn(), requestRender: vi.fn(), broadcastPing: vi.fn(),
    state: {
      map: map('a'), maps: mapsSignal.value, pins: pinsSignal.value, tokens: new Map(),
      isGM: () => true, activeMapId: 'a', roomMapId: 'a',
    },
  };
});
afterEach(() => {
  document.documentElement.classList.remove('reduced-motion');
  document.body.innerHTML = '';
  mapsSignal.value = new Map(); pinsSignal.value = new Map(); activeMapIdSignal.value = null;
});

describe('going to a connected map', () => {
  it('starts with the new map where its copy lay, at the same size on screen', () => {
    Object.assign(mr, { zoom: 2, panX: 30, panY: 7 });
    // The copy lies from square 11 of map a on. Its own squares have twice the pixels.
    expect(placeBesideMap(mr, 'a')).toEqual({ zoom: 1, panX: 30 + 11 * 40 * 2, panY: 7 });
  });

  it('has no such place for a map that is not connected, or that a player may not see', () => {
    expect(placeBesideMap(mr, 'c')).toBeNull();
    mr.state.isGM = () => false;
    expect(placeBesideMap(mr, 'a')).toBeNull();
  });

  it('moves from there to the view the map opens with', () => {
    slideFrom(mr, { zoom: 2, panX: 400, panY: 0 });
    expect(viewNow()).toEqual({ zoom: 2, panX: 400, panY: 0 });
    // Without its layers an animation leaves them to batched draws, and some trail by a frame.
    expect(frames[0].layers).toEqual(['every layer']);
    at(250);
    expect(mr.panX).toBeGreaterThan(0);
    expect(mr.panX).toBeLessThan(400);
    at(10_000);
    expect(viewNow()).toEqual({ zoom: 1, panX: 0, panY: 0 });
    expect(frames).toEqual([]);
    expect(mr.requestRender).toHaveBeenCalled();
  });

  it('stops where it is once somebody moves the map', () => {
    slideFrom(mr, { zoom: 2, panX: 400, panY: 0 });
    at(100);
    mr.panX = 123;
    at(200);
    expect(mr.panX).toBe(123);
    expect(frames).toEqual([]);
  });

  it('changes at once under reduced motion', () => {
    document.documentElement.classList.add('reduced-motion');
    slideFrom(mr, { zoom: 2, panX: 400, panY: 0 });
    fadeIn(mr);
    expect(viewNow()).toEqual({ zoom: 1, panX: 0, panY: 0 });
    expect(frames).toEqual([]);
    expect(mr.stage.content.animate).not.toHaveBeenCalled();
  });
});

describe('the pictures of two maps that change places', () => {
  const picture = (src) => ({ src, complete: true, naturalWidth: 10 });
  const layer = { image_url: '/keep.webp', id: 'l' };

  it('uses the size that is here already, and the full one for the open map once it lands', () => {
    mr._tokenImages = new Map([['/keep.webp', picture('full')]]);
    expect(copyImage(mr, layer).src).toBe('full');
    mr._tokenImages = new Map([['/keep.webp#1600x1600', picture('small')]]);
    expect(mapImage(mr, layer).src).toBe('small');
    mr._tokenImages.set('/keep.webp', picture('full'));
    expect(mapImage(mr, layer).src).toBe('full');
  });
});

describe('bringing everyone to a place', () => {
  it('glides until the place is in the middle, and keeps it there on a resize', () => {
    glideTo(mr, 100, 50);
    at(10_000);
    expect(viewNow()).toEqual({ zoom: 1, panX: 300, panY: 250 });
    expect(mr._userFramedViewport).toBe(true);
  });

  it('sends the middle of the map window, kept inside the map', () => {
    bringEveryoneToView(mr);
    expect(mr.broadcastPing).toHaveBeenCalledWith(400, 300, undefined, { focus: true });
    mr.panX = 900;
    bringEveryoneToView(mr);
    expect(mr.broadcastPing).toHaveBeenLastCalledWith(0, 300, undefined, { focus: true });
  });

  it('marks the ping, and leaves the mark off a normal one', () => {
    const sendRoomEvent = vi.fn().mockResolvedValue({});
    const real = Object.assign(Object.create(MapRenderer.prototype), { _pingsApi: { addPing: vi.fn() }, state: { map: map('a'), sendRoomEvent } });
    bringEveryoneTo(real, 40, 40);
    real.broadcastPing(40, 40);
    expect(sendRoomEvent.mock.calls.map(([, content]) => content.focus)).toEqual([true, undefined]);
  });

  it('is for a GM on the map that players are on', () => {
    expect(canBringEveryone(mr.state)).toBe(true);
    expect(canBringEveryone({ ...mr.state, activeMapId: 'b' })).toBe(false);
    expect(canBringEveryone({ ...mr.state, isGM: () => false })).toBe(false);
  });

  it('is in the menu of the map and in the command palette', () => {
    showMapContextMenu(mr, 0, 0, 2, 3);
    [...document.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent === 'Bring Everyone Here').click();
    expect(mr.broadcastPing).toHaveBeenCalledWith(100, 140, undefined, { focus: true });
    const labels = (isGM) => buildPaletteCommands({ state: mr.state, mapRenderer: mr }, { isGM, combatActive: false }).map((c) => c.label);
    expect(labels(true)).toContain('Bring everyone to this part of the map');
    mr.state.roomMapId = 'b';
    expect(labels(true)).not.toContain('Bring everyone to this part of the map');
  });

  it.each([
    ['a GM', '@gm:hs', {}, true],
    ['a player', '@player:hs', {}, false],
    ['a GM, long ago', '@gm:hs', { _historical: true }, false],
  ])('from %s moves the view: %s', async (_who, sender, extra, moves) => {
    const mapRenderer = { addPing: vi.fn(), glideTo: vi.fn() };
    const state = { map: map('a'), mapRenderer, powerLevels: { users: { '@gm:hs': 100 } } };
    await handleTimelineEvent({ clientManager: { userId: '@me:hs' }, state }, {
      type: EVENT_TYPES.PING, sender, content: { map_id: 'a', x_frac: 5000, y_frac: 5000, focus: true }, ...extra,
    });
    expect(mapRenderer.addPing).toHaveBeenCalled();
    expect(mapRenderer.glideTo.mock.calls).toEqual(moves ? [[200, 200]] : []);
  });
});
