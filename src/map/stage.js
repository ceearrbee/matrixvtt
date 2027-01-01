/**
 * Konva Stage bootstrap.
 *
 * The host element is a plain `<div id="map-canvas">`, not a
 * `<canvas>`. The Stage mounts directly into it, filling the
 * div's client box. In the Table look on a desk it is as large as the whole
 * table, so that maps run on under the shelf, the cards and the notebook.
 * `mr.view` is the map window inside it, and pan and zoom count from there.
 */

import Konva from 'konva';
import { activeMapIdSignal, mapsSignal } from '../state/signals.js';
import { ZOOM_MIN, ZOOM_MAX } from './input/pan-zoom.js';
import { copiesOnShow } from './copies-on-show.js';
import { isMobileViewport } from '../ui/useIsMobile.js';

const FIT_MARGIN = 0.95;
/** How many squares of each connected map the opening view shows. */
const PEEK_SQUARES = 4;

export function createStage(mr) {
  const host = mr.canvas;
  if (!host) return;
  if (!document.createElement('canvas').getContext?.('2d')) return;
  mr.stage = new Konva.Stage({ container: host, width: 800, height: 600 });
  mr.stageContainer = host;
  resizeStage(mr);
}

export function destroyStage(mr) {
  mr.stage?.destroy();
  mr.stage = null;
  mr.stageContainer = null;
}

export function resizeStage(mr) {
  if (!mr.stage || !mr.canvas) return;
  const host = mr.canvas.getBoundingClientRect();
  const width = host.width || 800;
  const height = host.height || 600;
  const table = isMobileViewport() ? null : mr.canvas.closest('.table-surface')?.getBoundingClientRect();
  mr.view = table ? { x: host.left - table.left, y: host.top - table.top, width, height } : { x: 0, y: 0, width, height };
  mr.stage.width(table?.width || width);
  mr.stage.height(table?.height || height);
  Object.assign(mr.stage.content.style, { left: `${-mr.view.x}px`, top: `${-mr.view.y}px` });
}

/**
 * Apply the current pan/zoom viewport to the Stage so its layers
 * paint in the same world space. Called from `MapRenderer.render()`
 * once per frame.
 */
export function syncStageTransform(mr) {
  if (!mr.stage) return;
  mr.stage.scaleX(mr.zoom);
  mr.stage.scaleY(mr.zoom);
  mr.stage.x(mr.panX + (mr.view?.x ?? 0));
  mr.stage.y(mr.panY + (mr.view?.y ?? 0));
}

/**
 * Frame the active map inside the map window at a sensible zoom and centre
 * it, with a part of each connected map except on a phone. Runs on first
 * map load, on switch-to-a-different-map, when the connected maps change,
 * and on resize() before the user has touched pan/zoom. Once the user pans or
 * zooms, `mr._userFramedViewport` flips true and the caller decides
 * whether to call this again (resize() respects the flag; the map-id
 * effect clears it on every map change).
 *
 * No-op when there's no active map, the map has zero dimensions, or
 * the stage hasn't been sized yet (host element with 0×0 box).
 */
export function fitToViewport(mr) {
  if (!mr.stage) return;
  const id = activeMapIdSignal.value;
  if (!id) return;
  const map = mapsSignal.value.get(id);
  if (!map) return;
  const px = map.cell_px;
  if (!(map.width_cells * px > 0 && map.height_cells * px > 0)) return;
  const { width: sw, height: sh } = mr.view;
  if (!(sw > 0 && sh > 0)) return;
  const { left, top, right, bottom } = squaresToShow(mr, map);
  const w = (right - left) * px;
  const h = (bottom - top) * px;
  const fit = Math.min(sw / w, sh / h) * FIT_MARGIN;
  const zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, fit));
  mr.zoom = zoom;
  mr.panX = (sw - w * zoom) / 2 - left * px * zoom;
  mr.panY = (sh - h * zoom) / 2 - top * px * zoom;
  mr.render();
}

function squaresToShow(mr, map) {
  const shown = { left: 0, top: 0, right: map.width_cells, bottom: map.height_cells };
  for (const { side, x, y, w, h } of isMobileViewport() ? [] : copiesOnShow(mr)) {
    if (side === 'left') shown.left = Math.min(shown.left, x + w - Math.min(w, PEEK_SQUARES));
    if (side === 'right') shown.right = Math.max(shown.right, x + Math.min(w, PEEK_SQUARES));
    if (side === 'top') shown.top = Math.min(shown.top, y + h - Math.min(h, PEEK_SQUARES));
    if (side === 'bottom') shown.bottom = Math.max(shown.bottom, y + Math.min(h, PEEK_SQUARES));
  }
  return shown;
}
