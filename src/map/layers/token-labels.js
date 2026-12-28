import { partsOf } from './token-group.js';
import { placeMapLabels } from '../place-map-labels.js';
import { clampLabelX } from '../token-label-layout.js';

/**
 * After all groups are positioned by their per-token sync pass, place each
 * token's name label just ABOVE its token, stacking labels upward in discrete
 * rows whenever two would overlap (crowded combat clusters). Delegates the
 * placement math to the pure, unit-tested `layoutTokenLabels` helper. A name
 * without room shows while its token is selected or under the pointer.
 *
 * Groups sit at the token's world centre with children in group-local coords
 * (token centre = local 0,0). The helper works in world space, so each anchor
 * is converted back to local before being applied to the `name` node. Label
 * width is the *measured* text width capped at the box width (radius*4) - the
 * same cap the `ellipsis` trim uses - so collision boxes match what's drawn.
 */
export function placeAllLabels(tokenGroups, pinGroups, mr) {
  /** @type {import('../place-map-labels.js').LabelEntry[]} */
  const entries = [];
  const zoom = mr?.zoom || 1;

  // Token labels: group sits at the token's world centre, the `name` node
  // is in group-local coords, so the world anchor is converted back to
  // local on apply. Width is scaled to allow at least 140px on screen
  // so names remain readable without collapsing to ellipsis on zoom-out.
  for (const [id, group] of tokenGroups) {
    const { name, body } = partsOf.get(group);
    if (!name.text()) continue;
    const radius = body.radius();
    const { x: wx, y: wy } = group.position();
    name.width('auto');
    const measured = name.getTextWidth();
    const maxLabelWidth = Math.max(radius * 4, 140 / zoom);
    const w = Math.min(measured, maxLabelWidth);
    name.width(w);
    // The selected token has the first choice of a place.
    entries[id === mr.selectedToken ? 'unshift' : 'push']({
      id: `tok:${id}`,
      box: { x: wx - radius, y: wy - radius, w: radius * 2, h: radius * 2 },
      labelWidth: w,
      labelHeight: name.fontSize?.() ?? 12,
      apply: (a) => {
        name.position({ x: a.x - wx, y: a.y - wy });
        group.setAttr('nameHidden', a.hidden && id !== mr.selectedToken);
        name.visible(!group.getAttr('nameHidden'));
      },
    });
  }

  // Pin labels: pin groups sit at 0,0 with children drawn in world coords,
  // so the anchor is applied directly. A label may not run past the map's
  // right edge, and is no wider than the map.
  const map = mr?.state?.map;
  const mapWidth = map?.width_cells > 0 ? map.width_cells * (map.cell_px ?? 40) : 0;
  for (const [id, group] of (pinGroups || new Map())) {
    const label = group.findOne('.label');
    const marker = group.findOne('.marker');
    if (!label || !label.text() || !marker) continue;
    const cx = marker.x();
    const cy = marker.y();
    const r = marker.radius?.() ?? 8;
    label.width('auto');
    const measured = label.getTextWidth();
    const maxPinWidth = Math.max(120, 140 / zoom);
    const w = Math.min(measured, maxPinWidth, mapWidth || Infinity);
    label.width(w);
    entries.push({
      id: `pin:${id}`,
      box: { x: cx - r, y: cy - r, w: r * 2, h: r * 2 },
      labelWidth: w,
      labelHeight: label.fontSize?.() ?? 12,
      apply: (a) => label.position({ x: clampLabelX(a.x, w, mapWidth), y: a.y }),
    });
  }

  // Collect pin markers as obstacles so token labels avoid overlapping pins
  const obstacles = [];
  for (const [id, group] of (pinGroups || new Map())) {
    const marker = group.findOne('.marker');
    if (marker) {
      const cx = marker.x();
      const cy = marker.y();
      const r = marker.radius?.() ?? 10;
      obstacles.push({ id: `pin-marker:${id}`, x: cx - r, y: cy - r, w: r * 2, h: r * 2 });
    }
  }

  placeMapLabels(entries, obstacles);
}
