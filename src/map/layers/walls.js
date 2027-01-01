/**
 * Konva walls layer.
 *
 * Walls are a GM visual: one Konva.Line each, dashed and greenish when sight
 * goes through. Doors are drawn by `door-leaf.js`, and players get the ones
 * shown to them. Also draws the wall being dragged out, which lives on
 * `mr.drawing`, so MapRenderer.render() calls sync() per frame.
 *
 * The line-of-sight darkness mask (non-GM vision cone) is drawn by the
 * fog layer, which lies above and covers what a player has not explored.
 */

import { effect } from '@preact/signals';
import Konva from 'konva';
import { wallsSignal, activeMapIdSignal, mapsSignal } from '../../state/signals.js';
import { asksSignal } from '../../state/ui-signals.js';
import { doorVisible } from '../doors.js';
import { drawsGmView } from '../view-as-player.js';
import { buildDoor } from './door-leaf.js';

const SEE_THROUGH_COLOR = 'rgba(120, 200, 140, 0.7)';
const WALL_COLOR = 'rgba(255, 140, 60, 0.7)';
const PREVIEW_COLOR = 'rgba(255, 200, 120, 0.9)';

export function createWallsLayer(stage, mr) {
  const layer = new Konva.Layer({ listening: false });
  stage.add(layer);

  const lines = new Map();
  const doors = new Map();

  const preview = new Konva.Line({
    name: 'preview',
    listening: false, visible: false, stroke: PREVIEW_COLOR, lineCap: 'round',
  });
  layer.add(preview);

  let _lastCommittedSig = '';

  function isGM() {
    return drawsGmView(mr);
  }

  function shownWalls(gm) {
    const activeId = activeMapIdSignal.value;
    return [...(wallsSignal.value ?? [])].filter(([, w]) => w?.map_id === activeId && w.p1 && w.p2
      && [w.p1.x, w.p1.y, w.p2.x, w.p2.y].every(Number.isFinite) && (gm || doorVisible(w, gm)));
  }

  function drawWall(id, w, zoom) {
    let line = lines.get(id);
    if (!line) {
      line = new Konva.Line({ listening: false, lineCap: 'round' });
      lines.set(id, line);
      layer.add(line);
    }
    const seeThrough = w.blocks_sight === false;
    line.points([w.p1.x, w.p1.y, w.p2.x, w.p2.y]);
    line.strokeWidth(2 / zoom);
    line.stroke(seeThrough ? SEE_THROUGH_COLOR : WALL_COLOR);
    line.dash(seeThrough ? [4 / zoom, 4 / zoom] : []);
  }

  function syncCommitted() {
    const gm = isGM();
    const zoom = Number.isFinite(mr.zoom) && mr.zoom > 0 ? mr.zoom : 1;
    const cellPx = mr.state?.map?.cell_px || 40;
    const asked = new Set(gm ? asksSignal.value.filter((a) => a.kind === 'door').map((a) => a.targetId) : []);
    const shown = shownWalls(gm);
    const sig = JSON.stringify([zoom, cellPx, [...asked], shown.map(([id, w]) => [
      id, w.p1.x, w.p1.y, w.p2.x, w.p2.y, w.is_portal, w.is_open, w.blocks_sight, w.players_see])]);
    if (sig === _lastCommittedSig) return;
    _lastCommittedSig = sig;

    for (const door of doors.values()) door.destroy();
    doors.clear();
    const keep = new Set();
    for (const [id, w] of shown) {
      if (w.is_portal === true) {
        doors.set(id, buildDoor(w, { cellPx, zoom, asked: asked.has(id) }));
        continue;
      }
      keep.add(id);
      drawWall(id, w, zoom);
    }
    if (doors.size > 0) layer.add(...doors.values());
    for (const [id, line] of lines) {
      if (!keep.has(id)) {
        line.destroy();
        lines.delete(id);
      }
    }
  }

  function syncPreview() {
    const drawing = mr.drawing;
    const show = isGM()
      && mr.activeTool === 'wall'
      && drawing?.isActive && drawing.start && drawing.current
      && Number.isFinite(drawing.start.x) && Number.isFinite(drawing.start.y)
      && Number.isFinite(drawing.current.x) && Number.isFinite(drawing.current.y);
    if (!show) { preview.visible(false); return; }
    const zoom = Number.isFinite(mr.zoom) && mr.zoom > 0 ? mr.zoom : 1;
    preview.visible(true);
    preview.points([drawing.start.x, drawing.start.y, drawing.current.x, drawing.current.y]);
    preview.strokeWidth(2 / zoom);
    preview.dash([6 / zoom, 4 / zoom]);
  }

  function sync() {
    const activeId = activeMapIdSignal.value;
    const map = mr.state?.map || (activeId ? mapsSignal.value?.get(activeId) : null);
    if (map && typeof map.width_cells === 'number' && typeof map.height_cells === 'number'
        && typeof map.cell_px === 'number') {
      const w = map.width_cells * map.cell_px;
      const h = map.height_cells * map.cell_px;
      layer.clipFunc((ctx) => { ctx.rect(0, 0, w, h); });
    } else {
      layer.clipFunc(null);
    }
    syncCommitted();
    syncPreview();
    layer.batchDraw();
  }

  const dispose = effect(() => {
    wallsSignal.value;
    activeMapIdSignal.value;
    mapsSignal.value;
    asksSignal.value;
    sync();
  });

  return { layer, lines, doors, dispose, sync };
}
