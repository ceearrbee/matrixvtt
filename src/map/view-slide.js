/** How the view of the map gets from one place to another: a slide, or a short fade. */
import Konva from 'konva';
import { activeMapIdSignal, mapsSignal } from '../state/signals.js';
import { prefersReducedMotion } from '../utils/reduced-motion.js';
import { copiesOnShow } from './copies-on-show.js';
import { syncStageTransform } from './stage.js';

const SLIDE_MS = 500;
const FADE_MS = 200;

const viewOf = ({ zoom, panX, panY }) => ({ zoom, panX, panY });
const easeInOut = (t) => t * t * (3 - 2 * t);

/** The view that puts the active map where its copy lay beside `fromMapId`, or null if no copy did. */
export function placeBesideMap(mr, fromMapId) {
  const copy = copiesOnShow(mr, fromMapId).find((c) => c.mapId === activeMapIdSignal.value);
  if (!copy) return null;
  const square = mapsSignal.value.get(fromMapId).cell_px * mr.zoom;
  return { zoom: square / copy.map.cell_px, panX: mr.panX + copy.x * square, panY: mr.panY + copy.y * square };
}

/** Slides from `start` to the present view. It ends early once anything else moves the map. */
export function slideFrom(mr, start) {
  if (prefersReducedMotion()) return;
  const end = viewOf(mr);
  let shown;
  const show = (view) => {
    shown = view;
    Object.assign(mr, view);
    syncStageTransform(mr);
  };
  // With the layers named here Konva draws them all in one frame. A batched draw let some of them trail.
  const animation = new Konva.Animation(({ time }) => {
    const isTakenOver = !mr.stage || Object.keys(shown).some((key) => mr[key] !== shown[key]);
    if (!isTakenOver) {
      const left = 1 - easeInOut(Math.min(1, time / SLIDE_MS));
      const between = (key) => end[key] + (start[key] - end[key]) * left;
      show({ zoom: between('zoom'), panX: between('panX'), panY: between('panY') });
    }
    if (!isTakenOver && time < SLIDE_MS) return;
    animation.stop();
    // Line widths and labels are laid out for one zoom, which has changed.
    if (mr.stage) mr.requestRender();
  }, mr.stage.getLayers());
  show(start);
  animation.start();
}

export function fadeIn(mr) {
  if (prefersReducedMotion()) return;
  mr.stage?.content.animate?.([{ opacity: 0 }, { opacity: 1 }], FADE_MS);
}

/** Puts a point of the map in the middle of the map window. */
export function centreOn(mr, x, y) {
  mr.panX = mr.view.width / 2 - x * mr.zoom;
  mr.panY = mr.view.height / 2 - y * mr.zoom;
}

/** Slides to a point, and stays there when the window changes size. */
export function glideTo(mr, x, y) {
  const start = viewOf(mr);
  centreOn(mr, x, y);
  mr._userFramedViewport = true;
  mr.renderPanFrame();
  slideFrom(mr, start);
}
