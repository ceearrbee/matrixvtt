/**
 * Eye-slash marker for what only the GM can see: a hidden token or a
 * GM-only pin. The nodes are built once and only moved, scaled and
 * toggled afterwards, so a frame of dragging allocates nothing.
 *
 * A token's badge sits beside its group in the layer, not inside it,
 * because the group is drawn at 0.4 opacity while the token is hidden.
 */

import Konva from 'konva';
import { MAP_COLORS } from '../../utils/ui-constants.js';

const CENTRE = 8;
const DISC_RADIUS = 10;
const EYE_PATH = 'M1.5 8 C 4 3.5, 12 3.5, 14.5 8 C 12 12.5, 4 12.5, 1.5 8 Z';
// The glyph is 20 units across; this puts it near 14 screen pixels at any zoom.
const SCREEN_SCALE = 0.7;

function buildHiddenBadge() {
  const badge = new Konva.Group({
    name: 'hiddenBadge', visible: false, listening: false, offsetX: CENTRE, offsetY: CENTRE,
  });
  badge.add(new Konva.Circle({ x: CENTRE, y: CENTRE, radius: DISC_RADIUS, fill: MAP_COLORS.OUTLINE, listening: false }));
  badge.add(new Konva.Path({ data: EYE_PATH, stroke: MAP_COLORS.INK, strokeWidth: 1.2, listening: false }));
  badge.add(new Konva.Circle({ x: CENTRE, y: CENTRE, radius: 1.8, fill: MAP_COLORS.INK, listening: false }));
  badge.add(new Konva.Line({
    points: [2.5, 2.5, 13.5, 13.5], stroke: MAP_COLORS.INK, strokeWidth: 1.6, lineCap: 'round', listening: false,
  }));
  return badge;
}

/** Show the badge centred on (x, y) at a fixed on-screen size, or hide it. */
function placeHiddenBadge(badge, { show, x, y, zoom }) {
  badge.visible(show);
  if (!show) return;
  const scale = SCREEN_SCALE / zoom;
  badge.position({ x, y });
  badge.scale({ x: scale, y: scale });
}

const TOKEN_CORNER = 0.65;

/** Keep one badge per hidden token, at the token's upper left. */
export function syncTokenBadge(layer, badges, id, { show, group, radius, zoom }) {
  let badge = badges.get(id);
  if (!badge) {
    if (!show) return;
    badge = buildHiddenBadge();
    badges.set(id, badge);
    layer.add(badge);
  }
  const wasShown = badge.visible();
  placeHiddenBadge(badge, {
    show,
    x: group.x() - radius * TOKEN_CORNER,
    y: group.y() - radius * TOKEN_CORNER,
    zoom,
  });
  if (show && !wasShown) badge.moveToTop();
}

export function pruneTokenBadges(badges, keep) {
  for (const [id, badge] of badges) {
    if (keep.has(id)) continue;
    badge.destroy();
    badges.delete(id);
  }
}

/** One badge per GM-only pin: built on first need, then only moved. */
export function syncPinBadge(group, pin, { x, y, zoom }) {
  let badge = group.findOne('.hiddenBadge');
  if (!pin.gm_only) {
    badge?.destroy();
    return;
  }
  if (!badge) {
    badge = buildHiddenBadge();
    group.add(badge);
  }
  placeHiddenBadge(badge, { show: true, x, y, zoom });
  badge.moveToTop();
}
