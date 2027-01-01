/** Moving weather: when it shows, how often it draws, and that it stands still for reduced motion. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Konva from 'konva';
import { mapsSignal, activeMapIdSignal, settingsSignal } from '../state/signals.js';
import { createWeatherLayer } from '../map/layers/weather.js';
import { createWeatherShow, WEATHER } from '../map/weather-show.js';

// happy-dom has no 2D context. This one answers every call with an object that takes colour stops and holds one pixel.
const context2d = (canvas) => new Proxy({ canvas }, {
  get: (target, key) => target[key] ?? (() => ({ addColorStop: () => {}, a: 1, data: [0, 0, 0, 0] })),
});

const map = (rest = {}) => ({ id: 'm1', width_cells: 10, height_cells: 8, cell_px: 40, ...rest });
const setScene = (environment, rest) => {
  mapsSignal.value = new Map([['m1', map(rest)]]);
  activeMapIdSignal.value = 'm1';
  settingsSignal.value = { environment };
};

let stage;
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () { return /** @type {any} */ (context2d(this)); });
  setScene(undefined);
  stage = new Konva.Stage({ container: document.createElement('div'), width: 400, height: 300 });
});
afterEach(() => {
  stage.destroy();
  document.documentElement.classList.remove('reduced-motion');
  mapsSignal.value = new Map();
  activeMapIdSignal.value = null;
  settingsSignal.value = {};
});

describe('createWeatherLayer', () => {
  let api;
  afterEach(() => api.dispose());

  it.each(['rain', 'snow', 'fog', 'storm'])('shows %s', async (weather) => {
    api = createWeatherLayer(stage);
    expect(api.layer.visible()).toBe(false);
    setScene({ weather });
    await vi.waitFor(() => expect(api.layer.visible()).toBe(true));
  });

  it('keeps weather at night', async () => {
    api = createWeatherLayer(stage);
    setScene({ weather: 'rain', time_of_day: 'night' });
    await vi.waitFor(() => expect(api.layer.visible()).toBe(true));
  });

  it('goes with clear weather, and on a map with its own lighting', async () => {
    api = createWeatherLayer(stage);
    setScene({ weather: 'rain' });
    await vi.waitFor(() => expect(api.layer.visible()).toBe(true));
    setScene({ weather: 'clear' });
    expect(api.layer.visible()).toBe(false);
    setScene({ weather: 'rain' });
    expect(api.layer.visible()).toBe(true);
    setScene({ weather: 'rain' }, { env_tint: 'cave' });
    expect(api.layer.visible()).toBe(false);
  });
});

describe('createWeatherShow', () => {
  const scene = { weather: 'rain', width: 400, height: 320, cellPx: 40 };
  const show = () => {
    const layer = new Konva.Layer({ visible: false });
    stage.add(layer);
    return { layer, ...createWeatherShow(layer) };
  };

  it('draws 20 times a second at most', () => {
    const { play, tick } = show();
    play(scene);
    const drawn = Array.from({ length: 120 }, (_, i) => tick({ time: 1000 + i * (1000 / 120) })).filter((r) => r !== false);
    expect(drawn.length).toBeGreaterThan(14);
    expect(drawn.length).toBeLessThanOrEqual(20);
    play(null);
  });

  it('stands still under reduced motion, but is there', () => {
    document.documentElement.classList.add('reduced-motion');
    const { layer, play, tick } = show();
    play(scene);
    expect(layer.visible()).toBe(true);
    expect(tick({ time: 5000 })).toBe(false);
    play(null);
  });

  it('has a drawing for every kind but clear', () => {
    expect(Object.keys(WEATHER).sort()).toEqual(['fog', 'rain', 'snow', 'storm']);
  });
});
