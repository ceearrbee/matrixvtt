/**
 * Moving rain, snow and fog, over the tint and under the tokens.
 *
 * The drawing code loads once a map needs it. If it fails to load, the tint
 * of `env-tint.js` still shows the weather.
 */
import { effect } from '@preact/signals';
import Konva from 'konva';
import { activeMapIdSignal, mapsSignal, settingsSignal } from '../../state/signals.js';
import { logger } from '../../utils/logger.js';

/** What to show, or null. A map with its own lighting has no weather, as in the tint layer. */
function currentScene() {
  const map = mapsSignal.value.get(activeMapIdSignal.value);
  const weather = /** @type {any} */ (settingsSignal.value)?.environment?.weather;
  if (!map || (map.env_tint ?? null) !== null || !weather || weather === 'clear') return null;
  const { width_cells: w, height_cells: h, cell_px: cellPx } = map;
  return { weather, width: w * cellPx, height: h * cellPx, cellPx };
}

export function createWeatherLayer(stage) {
  const layer = new Konva.Layer({ name: 'weather', listening: false, visible: false });
  stage.add(layer);
  /** @type {ReturnType<typeof import('../weather-show.js').createWeatherShow> | null} */
  let show = null;
  let loading = null;

  const stop = effect(() => {
    const scene = currentScene();
    if (show) show.play(scene);
    else if (scene) {
      loading ??= import('../weather-show.js').then((m) => {
        if (!layer.getStage()) return;
        show = m.createWeatherShow(layer);
        show.play(currentScene());
      }, (err) => logger.warn('map', 'The moving weather did not load', err));
    }
  });

  return { layer, dispose() { stop(); show?.play(null); } };
}
