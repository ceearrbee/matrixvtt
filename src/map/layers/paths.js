/**
 * Konva paths layer: a dashed line between the two pins of each path, with
 * its label and cost beside the middle. The names lie above every line. Sits under the pins. A line is rebuilt
 * only when its signature (path, end pin cells, zoom) changes.
 */

import { effect } from '@preact/signals';
import Konva from 'konva';
import { pinsSignal, pathsSignal, activeMapIdSignal } from '../../state/signals.js';
import { MAP_COLORS } from '../../utils/ui-constants.js';
import { drawsGmView } from '../view-as-player.js';
import { besideSegment, pathSegment, pathLabel, visiblePaths } from '../path-geometry.js';

const GM_ONLY_OPACITY = 0.5;

export function createPathsLayer(stage, mr) {
  const layer = new Konva.Layer({ listening: false });
  stage.add(layer);

  const lines = new Konva.Group({ listening: false });
  const names = new Konva.Group({ listening: false });
  layer.add(lines, names);
  const groups = new Map();
  const labels = new Map();
  const lastSig = new Map();

  function update(group, path, seg, id) {
    group.destroyChildren();
    labels.get(id)?.destroy();
    labels.delete(id);
    group.opacity(path.gm_only ? GM_ONLY_OPACITY : 1);
    const zoom = mr.zoom || 1;
    const points = [seg.x1, seg.y1, seg.x2, seg.y2];
    group.add(new Konva.Line({
      name: 'outline', points, stroke: MAP_COLORS.OUTLINE, strokeWidth: 4 / zoom, listening: false,
    }));
    group.add(new Konva.Line({
      name: 'line', points, stroke: mr._colors?.textInverse || MAP_COLORS.INK, strokeWidth: 2 / zoom,
      dash: [6 / zoom, 4 / zoom], listening: false,
    }));
    const text = pathLabel(path);
    if (!text) return;
    const label = new Konva.Text({
      name: 'label', wrap: 'none', ellipsis: true, opacity: group.opacity(), text, fill: mr._colors?.textInverse || MAP_COLORS.INK, fontSize: 12 / zoom, fontFamily: 'sans-serif',
      stroke: MAP_COLORS.OUTLINE, strokeWidth: 2 / zoom, fillAfterStrokeEnabled: true, listening: false,
    });
    label.width(Math.min(label.getTextWidth(), 160 / zoom));
    const at = besideSegment(seg, label.width(), label.fontSize(), 4 / zoom);
    label.position({ x: at.x - label.width() / 2, y: at.y - label.fontSize() / 2 });
    labels.set(id, label);
    names.add(label);
  }

  function sync() {
    const cellPx = mr.state?.map?.cell_px ?? 40;
    const zoom = mr.zoom || 1;
    const pins = pinsSignal.value;
    const shown = visiblePaths(pathsSignal.value, pins, { gm: drawsGmView(mr), mapId: activeMapIdSignal.value });
    const keep = new Set();
    for (const [id, path] of shown) {
      const seg = pathSegment(path, pins, cellPx);
      if (!seg) continue;
      keep.add(id);
      const sig = `${zoom}|${JSON.stringify(seg)}|${JSON.stringify(path)}`;
      if (lastSig.get(id) === sig) continue;
      let group = groups.get(id);
      if (!group) {
        group = new Konva.Group({ listening: false });
        groups.set(id, group);
        lines.add(group);
      }
      update(group, path, seg, id);
      lastSig.set(id, sig);
    }
    for (const [id, group] of groups) {
      if (keep.has(id)) continue;
      group.destroy();
      labels.get(id)?.destroy();
      labels.delete(id);
      groups.delete(id);
      lastSig.delete(id);
    }
    layer.batchDraw();
  }

  const dispose = effect(() => {
    pinsSignal.value;
    pathsSignal.value;
    activeMapIdSignal.value;
    sync();
  });

  return { layer, groups, labels, dispose, sync };
}
