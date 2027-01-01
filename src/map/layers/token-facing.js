/** Which way a token faces: an arrow, or its picture turned that way. */
const ARROW_OVERHANG_PX = 5;

export function facingArrowEnd({ x, y, radius, facing }) {
  if (facing === null || facing === undefined || !Number.isFinite(facing)) return null;
  const reach = (Number.isFinite(radius) ? radius : 18) + ARROW_OVERHANG_PX;
  const bx = Number.isFinite(x) ? x : 0;
  const by = Number.isFinite(y) ? y : 0;
  const fx = bx + Math.cos(facing) * reach;
  const fy = by + Math.sin(facing) * reach;
  if (!Number.isFinite(fx) || !Number.isFinite(fy)) return null;
  return { x: fx, y: fy };
}

/** Pictures drawn from above look down the page, so the bottom edge goes first. */
export function syncFacing({ facing: arrow, sprite }, token, { radius, zoom }) {
  const end = facingArrowEnd({ x: 0, y: 0, radius, facing: token.facing });
  const turns = Boolean(end) && token.turn_picture === true && sprite.visible();
  sprite.rotation(turns ? (token.facing * 180) / Math.PI - 90 : 0);
  arrow.visible(Boolean(end) && !turns);
  if (!arrow.visible()) return;
  arrow.points([0, 0, end.x, end.y]);
  arrow.strokeWidth(2 / zoom);
}
